// The home page: the chrome alien head covered in glyphs, with the site's menu floating around it.
// This is the clock. Each frame it asks the menu how hot the alien should be, and hands the scene to the graphics card.
import { densityFor } from "./density.js";
import { createAlien } from "./home/alien.js";
import { createBlink } from "./home/blink.js";
import { createCase } from "./home/case.js";
import { clamp } from "./home/colour.js";
import { createDemo } from "./home/demo.js";
import { createMenu } from "./home/menu.js";
import { ease, motion } from "./home/motion.js";
import { createPanels } from "./home/panels.js";

const hero = document.querySelector(".hero"),
  main = hero.parentElement,
  canvas = hero.querySelector("canvas"),
  field = main.querySelector(".field"),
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
const stage = {}; // where everything sits
const LEAVES = 0.5; // seconds for the alien to go as a page comes, as in index.html
let alien = null,
  starting = false,
  gone = 0, // how far along that way: 1 is behind an open page, where nothing is drawn
  copied = false, // the field is ready behind a page
  finest = 2, // canvas pixels to a CSS pixel, at most
  density = 1,
  moving,
  visible = true,
  frame = 0,
  last = 0,
  pace = 16;

const wake = () => {
  frame ||= requestAnimationFrame(tick);
};
const menu = createMenu(hero, wake),
  blink = createBlink(scene),
  demo = createDemo(demoButton, hero.querySelector("#status"), wake),
  showcase = createCase(document.querySelector("#voxel-case"), hero.querySelector("#status"), () => setMoving(!moving)),
  panels = createPanels(hero, (link) => {
    if (link) demo.stop();
    menu.attend(link);
    showcase.show(link?.hash === "#voxel-case");
    main.classList.toggle("paged", !!link);
  });
// The demo shows on the alien, so starting it closes a page
demoButton.addEventListener("click", () => {
  if (!demo.running || !panels.open) return;
  panels.close();
  demoButton.focus({ preventScroll: true }); // closing a page moves the focus to its own item
});

// Where the head sits. On a phone it leaves room for the ring under its chin.
const place = (width, height) => {
  const phone = width <= 900,
    radius = phone ? Math.min(width * 0.46, (height - 150) / 2) : Math.min(height * 0.42, width * 0.3);
  return {
    width,
    height,
    phone,
    cell: phone ? 9 : 11,
    x: width / 2,
    y: phone ? height / 2 - 28 : height * 0.49,
    radius,
    ring: Math.min(width * 0.44, Math.max(radius * 1.15, 170)),
    zoom: phone ? 1 : clamp(Math.min(width / 1920, height / 1080), 1, 1.6), // a very large screen gets larger words
  };
};
const resize = () => {
  const { width, height } = hero.getBoundingClientRect();
  Object.assign(stage, place(width, height));
  density = densityFor(width, height, finest);
  main.style.setProperty("--zoom", stage.zoom);
  menu.resize(stage);
  copied = false;
  if (gone < 1) alien?.resize(stage, stage, density);
  wake();
};

const tick = (now) => {
  frame = 0;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  motion.awake = false;
  const was = gone,
    goal = +panels.open;
  if (gone !== goal) {
    gone = moving ? clamp(gone + Math.sign(goal - gone) * (dt / LEAVES)) : goal;
    motion.awake = true;
  }
  // Behind a page the alien leaves one still picture of its glyphs. It gives back its own canvas, which is most of its
  // memory, and keeps the rest to return at once.
  const copying = goal && !copied && alien;
  if (was === 1 && (copying || gone < 1)) alien?.resize(stage, stage, density);
  if (copying) copied = alien.copyField(field, { ...scene, heat: 0 });
  if (gone === 1 && (copying || was < 1)) alien?.rest();
  if (!gone && copied) {
    field.width = field.height = 1;
    copied = false;
  }
  main.classList.toggle("gone", gone === 1);
  const lively = moving && gone < 1;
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
  if (swipe) scene.yaw = ease(scene.yaw, swipe.spin, 9, dt);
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
  if (gone < 1) hero.classList.toggle("drawn", !!alien?.draw(scene));

  // A slow device draws fewer pixels
  if (gone < 1) pace += (dt * 1000 - pace) * 0.03;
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
  if (moving) start(true);
});
reduced.addEventListener("change", () => setMoving(!reduced.matches && fixedSecond === null));
for (const type of ["pointermove", "pointerdown", "keydown", "wheel"])
  addEventListener(type, blink.disturb, { passive: true });

// Until here it's a plain page, and it stays one if this script doesn't load
document.documentElement.classList.add("single");
resize();
panels.show();
gone = +panels.open;
main.classList.toggle("gone", panels.open);
new ResizeObserver(resize).observe(hero);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) wake();
}).observe(hero);
document.fonts?.ready.then(resize);
// The page shows a picture of the alien first, and the live one fades in over it. The picture returns if the graphics card is lost.
// Where there is no graphics card the picture stays and nothing moves, until someone presses Play.
const start = async (anyway) => {
  if (alien || starting) return; // Play can be pressed before the first one is ready
  starting = true;
  try {
    alien = await createAlien(canvas, wake, anyway);
  } catch (error) {
    console.warn("The alien could not be drawn.", error);
  }
  starting = false;
  if (!alien) return setMoving(false);
  pace = 16;
  resize();
};
requestAnimationFrame(() => setTimeout(start));
