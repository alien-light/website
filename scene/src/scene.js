// The home page: the chrome alien head covered in glyphs, with the site's menu floating around it.
// This is the clock. Each frame it asks the menu how hot the alien should be, and hands the scene to the graphics card.
import { createAlien } from "./home/alien.js";
import { createBlink } from "./home/blink.js";
import { createDemo } from "./home/demo.js";
import { fillBands } from "./home/glyphs.js";
import { createMenu } from "./home/menu.js";
import { ease, motion } from "./home/motion.js";

const hero = document.querySelector(".hero"),
  canvas = hero.querySelector("canvas"),
  pause = hero.querySelector("#pause");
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
let alien = null,
  stage,
  density = Math.min(2, devicePixelRatio || 1),
  moving,
  visible = true,
  frame = 0,
  last = 0,
  pace = 16;

const wake = () => {
  frame ||= requestAnimationFrame(tick);
};
fillBands();
const menu = createMenu(hero, wake),
  blink = createBlink(scene),
  demo = createDemo(hero.querySelector("#demo"), hero.querySelector("#status"), wake);

// Where the head sits. On a phone it leaves room for the ring under its chin.
const resize = () => {
  const { width, height } = hero.getBoundingClientRect(),
    phone = width <= 900;
  stage = phone
    ? {
        width,
        height,
        phone,
        cell: 9,
        x: width / 2,
        y: height / 2 - 28,
        radius: Math.min(width * 0.46, (height - 150) / 2),
      }
    : { width, height, phone, cell: 11, x: width / 2, y: height * 0.49, radius: Math.min(height * 0.42, width * 0.3) };
  menu.resize(stage);
  alien?.resize(stage, stage, density);
  wake();
};

const tick = (now) => {
  frame = 0;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  motion.awake = moving || demo.running;
  if (moving) scene.time += dt;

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
  else if (moving) {
    const looking = pointer && !pointer.touch;
    scene.yaw = ease(
      scene.yaw,
      looking ? (pointer.x / stage.width - 0.5) * 1.4 : Math.sin(scene.time * 0.35) * 0.45,
      1.6,
      dt,
    );
    scene.lift = ease(scene.lift, looking ? (pointer.y / stage.height - 0.45) * 0.5 : 0, 1.6, dt);
    if (!running) blink.step(dt);
  }
  hero.classList.toggle("drawn", !!alien?.draw(scene));

  // A slow device draws fewer pixels
  pace += (dt * 1000 - pace) * 0.03;
  if (pace > 40 && density > 0.75) {
    density *= 0.8;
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

resize();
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
    alien = await createAlien(canvas, wake, anyway);
  } catch (error) {
    console.warn("The alien could not be drawn.", error);
  }
  if (!alien) return setMoving(false);
  pace = 16;
  resize();
};
requestAnimationFrame(() => setTimeout(start));
