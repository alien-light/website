// The menu that floats around the alien.
// Wide screens: three items a side, hidden until the cursor comes near the head. Phones: a ring under the chin that turns with a swipe.
// An item appears as glyphs and turns into words. Left alone it turns back and fades, unless movement is paused.
import { almond } from "./almond.js";
import { clamp, heatColour } from "./colour.js";
import { undoable } from "./escape.js";
import { glyphFor } from "./glyphs.js";
import { ease, motion } from "./motion.js";

const WORDS = 3,
  FAREWELL = 1.5; // seconds of stillness before the words go, and then the glyphs
const LEVELS = [-0.62, -0.04, 0.5]; // how far down the head each row sits, from crown (-1) to chin (1)
const OUTLINE = [0, 0.62, 0.82, 0.93, 0.96, 0.94, 0.86, 0.76, 0.64, 0.45, 0.1]; // half the head's width, from crown to chin
const TALL = 23; // half an item's height

const halfWidth = (level) => {
  const at = (level + 1) * 5,
    i = Math.floor(at);
  return OUTLINE[i] + (OUTLINE[i + 1] - OUTLINE[i]) * (at - i);
};
const near = (distance, far, close) => {
  const t = clamp((far - distance) / (far - close));
  return t * t * (3 - 2 * t);
};

// Each letter carries the glyph it appears from
const spell = (el, row) => {
  const name = el.textContent.trim();
  el.setAttribute("aria-label", name);
  el.draggable = false;
  el.innerHTML = `<span aria-hidden="true">${[...name].map((letter, i) => `<i style="--i:${i}"><b>${letter === " " ? "&nbsp;" : letter}</b>${letter === " " ? "" : `<svg viewBox="0 0 10 14"><path d="${glyphFor(row * 13 + i)}"/></svg>`}</i>`).join("")}</span><svg class="mark" aria-hidden="true"><path/><path/></svg><span class="glow" aria-hidden="true"><span class="body"></span></span><svg class="rim" aria-hidden="true"><path/></svg>`;
};

export const createMenu = (hero, wake, leave) => {
  const nav = hero.querySelector("#menu"),
    opener = hero.querySelector("#open");
  const items = [...nav.querySelectorAll("a, button")].map((el, index) => {
    spell(el, index);
    return {
      el,
      body: el.querySelector(".body"),
      lines: el.querySelectorAll(":is(.mark, .rim) path"),
      index,
      side: index < 3 ? -1 : 1,
      level: LEVELS[index % 3],
      shown: 0,
      warmth: 0,
    };
  });
  const count = items.length,
    angle = (2 * Math.PI) / count;
  const wrap = (steps) => ((((steps + count / 2) % count) + count) % count) - count / 2;

  let stage,
    pointer = null,
    open = false,
    held = false,
    paged = false, // a page is open over the alien
    shade = 1, // 0 hides every item, behind a page
    rest = 0;
  let turn = 1,
    goal = 1,
    swipe = null,
    swiped = false,
    cooling = 0,
    veil = 1;

  const front = () => items[((Math.round(goal) % count) + count) % count];
  const bring = (item) => {
    goal = Math.round(turn + wrap(item.index - turn));
  };
  const over = (item) =>
    Math.abs(pointer.x - item.x) <= (item.width * item.scale) / 2 && Math.abs(pointer.y - item.y) <= TALL * item.scale;
  const distance = (item) =>
    Math.hypot(
      Math.max(0, Math.abs(pointer.x - item.x) - (item.width * item.scale) / 2),
      Math.max(0, Math.abs(pointer.y - item.y) - TALL * item.scale),
    );
  const fromHead = (point) => {
    const x = point.x - stage.x,
      y = point.y - stage.y,
      k = Math.hypot(x / 0.93, y) / stage.radius;
    return k <= 1 ? 0 : Math.hypot(x, y) * (1 - 1 / k);
  };

  // Where an item goes, and its slant: one way on the left, the other on the right, and level in the middle
  const list = ({ index }) => {
    const columns = stage.height < 480 ? 2 : 1, // a phone on its side
      rows = count / columns;
    return {
      x: stage.width / 2 + (Math.floor(index / rows) - (columns - 1) / 2) * 190,
      y: stage.height / 2 + ((index % rows) - (rows - 1) / 2) * 56 * stage.zoom,
      scale: stage.zoom,
      opacity: 1,
      words: true,
      lean: 0,
    };
  };

  const ring = ({ index, width }, time) => {
    const a = wrap(index - turn) * angle,
      depth = Math.cos(a),
      scale = 0.72 + 0.28 * Math.max(0, depth),
      room = Math.max(0, stage.width / 2 - 6 - (width * scale) / 2);
    return {
      x: stage.x + clamp(Math.sin(a) * stage.ring, -room, room),
      y:
        stage.y +
        stage.radius +
        30 -
        Math.max(90, stage.radius * 0.42) * (1 - depth) +
        Math.sin(time * 1.1 + index * 1.7) * 2.5,
      scale,
      opacity: clamp((depth - 0.1) / 0.35) * veil,
      words: depth > 0.9 && veil > 0.6 && rest < WORDS + 2,
      lean: -clamp(Math.sin(a) * 1.16, -1, 1),
    };
  };

  const float = ({ index, side, level, width, shown }, time, yaw, lift, kept) => ({
    x: clamp(
      stage.x +
        side * (halfWidth(level) * stage.radius + (34 + width / 2 - (1 - shown) * 30) * stage.zoom) +
        yaw * stage.radius * 0.03 +
        Math.sin(time * 0.7 + index * 2.1) * 3,
      (width / 2 + 10) * stage.zoom,
      stage.width - (width / 2 + 10) * stage.zoom,
    ),
    y: stage.y + (level + lift * 0.04) * stage.radius + Math.sin(time * 0.9 + index * 1.7) * 5,
    scale: stage.zoom, // in step with the pages on a very large screen
    opacity: shown,
    words: shown > 0.85 && (rest < WORDS || kept),
    lean: -side,
  });

  const paint = (item, { x, y, scale, opacity, words, lean }, inUse) => {
    Object.assign(item, { x, y, scale, live: opacity > 0.3 });
    const { style, classList } = item.el;
    style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    style.opacity = opacity.toFixed(3);
    style.zIndex = Math.round(scale * 100);
    const shape = almond(item.width, +lean.toFixed(2));
    if (shape !== item.shape) {
      item.shape = shape;
      item.body.style.clipPath = `path("${shape}")`;
      for (const line of item.lines) line.setAttribute("d", shape);
      style.setProperty("--tilt", `${Math.round(lean * 45 + 45)}deg`);
    }
    classList.toggle("words", words);
    classList.toggle("live", item.live);
    classList.toggle("near", inUse);
  };

  const step = (dt, { time, yaw, lift }, moving) => {
    const focused = items.find(({ el }) => el === document.activeElement && el.matches(":focus-visible"));
    const hovered = pointer && items.find((item) => item.live && over(item));
    const { phone } = stage;
    if (phone) {
      if (!swipe) turn = ease(turn, goal, 9, dt);
      if (!swipe && turn === goal && cooling > 0) {
        cooling -= dt;
        motion.awake = true;
      }
      const still = moving && !paged && !swipe && !pointer?.touch && !open && !focused && !hovered && turn === goal;
      rest = still ? rest + dt : 0;
      const gone = rest > WORDS + 2 + FAREWELL;
      veil = ease(veil, gone ? 0 : 1, gone ? 5 : 7, dt);
      if (gone && veil < 0.02) {
        turn = goal += 1;
        rest = 0;
      }
    } else {
      rest = moving && !paged ? rest + dt : 0;
      if (rest > WORDS + FAREWELL) held = false;
    }
    shade = ease(shade, +!paged, 9, dt);
    for (const item of items) {
      const kept = open || focused || item === hovered;
      if (!phone) {
        const wanted = kept
          ? 1
          : rest > WORDS + FAREWELL
            ? 0
            : held
              ? 1
              : pointer
                ? Math.max(near(fromHead(pointer), 150, 50), item.x ? near(distance(item), 110, 30) : 0)
                : 0;
        item.shown = ease(item.shown, wanted, wanted > item.shown ? 11 : 3.5, dt);
      }
      const spot = open && phone ? list(item) : phone ? ring(item, time) : float(item, time, yaw, lift, kept);
      spot.opacity *= shade;
      paint(item, spot, !!hovered && !pointer.touch && item === hovered);
    }
    return feel(focused);
  };

  // How hot the alien runs, and from which side. Red on an item, then purple, and blue once the nearest one is out of reach.
  // A swipe heats it too, as each item reaches the front.
  const feel = (focused) => {
    const reach = clamp(stage.radius * 0.8, 170, 320),
      turning = stage.phone && !open && ((swiped && swipe) || turn !== goal || cooling > 0);
    let heat = 0,
      x = 0,
      y = 0;
    for (const item of items) {
      item.warmth =
        stage.phone && !item.live
          ? 0
          : focused
            ? +(item === focused)
            : turning
              ? Math.max(0, 1 - 2 * Math.abs(wrap(item.index - turn)))
              : pointer
                ? Math.max(0, 1 - distance(item) / reach)
                : 0;
      const dx = item.x - stage.x,
        dy = item.y - stage.y - stage.radius * 0.1,
        pull = item.warmth ** 4 / (Math.hypot(dx, dy) || 1);
      heat = Math.max(heat, item.warmth);
      x += dx * pull;
      y += dy * pull;
    }
    const size = Math.hypot(x, y);
    return { heat, from: size > 1e-6 ? [x / size, y / size] : null };
  };

  // The dots show how close the cursor is to each item, and in the demo they follow the load
  const tint = (load) =>
    items.forEach((item) => {
      const colour = heatColour(load ?? item.warmth);
      if (colour !== item.colour) item.el.style.setProperty("--glow", (item.colour = colour));
    });

  const setOpen = (value) => {
    open = value;
    held = false;
    rest = 0;
    // On a page the button opens no list
    for (const [name, now] of Object.entries({ "aria-controls": nav.id, "aria-expanded": open }))
      paged ? opener.removeAttribute(name) : opener.setAttribute(name, now);
    opener.querySelector("span").textContent = open ? "Close" : "Menu";
    hero.classList.toggle("listing", open);
    nav.inert = paged;
    undoable(shut, open);
    wake();
  };

  const shut = () => {
    setOpen(false);
    opener.focus();
  };

  const locate = (e) => {
    const box = hero.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, touch: e.pointerType === "touch" };
  };

  // On a page, Menu goes back to the alien with its items around it
  opener.addEventListener("click", () => {
    if (!paged) return setOpen(!open);
    leave();
    held = true;
  });
  hero.addEventListener("focusin", (e) => {
    rest = 0;
    const item = items.find(({ el }) => el === e.target);
    if (item && stage.phone && !swipe && item.el.matches(":focus-visible")) bring(item);
    wake();
  });
  hero.addEventListener("focusout", wake);
  hero.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "touch") {
      pointer = null;
      wake();
    }
  });

  hero.addEventListener("pointerdown", (e) => {
    rest = 0;
    swiped = false;
    if (paged) return; // a press beside a page is for the page
    const control = e.target.closest("a, button");
    if (e.pointerType === "touch") {
      pointer = locate(e);
      // There is no cursor to bring near, so a tap on the alien shows the menu, and a tap beside it hides it
      if (!stage.phone && !control) held = !held && fromHead(pointer) < stage.radius * 0.1;
    }
    if (stage.phone && !open && !e.button && !hero.querySelector(".tools").contains(control))
      swipe = { id: e.pointerId, start: e.clientX, from: turn, x: e.clientX, time: e.timeStamp, speed: 0, spin: 0 };
    wake();
  });
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" ? pointer?.touch : hero.contains(e.target)) {
      pointer = locate(e);
      rest = 0;
      wake();
    }
    if (e.pointerId !== swipe?.id) return;
    const moved = e.clientX - swipe.start,
      time = e.timeStamp - swipe.time;
    if (!swiped && Math.abs(moved) < 8) return;
    swiped = true;
    if (time > 0)
      Object.assign(swipe, {
        speed: swipe.speed * 0.4 + ((e.clientX - swipe.x) / time) * 0.6,
        x: e.clientX,
        time: e.timeStamp,
      });
    swipe.spin = clamp(moved / stage.ring, -1.1, 1.1);
    turn = swipe.from - moved / stage.ring / angle;
  });
  const release = (e) => {
    if (pointer?.touch) pointer = null;
    if (e.pointerId === swipe?.id) {
      if (swiped) {
        // A flick carries on. A short swipe still moves one item along.
        const speed = e.timeStamp - swipe.time > 90 ? 0 : swipe.speed,
          moved = turn - swipe.from;
        goal = Math.round(turn + clamp((-speed * 160) / stage.ring / angle, -1.4, 1.4));
        if (goal === Math.round(swipe.from) && Math.abs(moved) > 0.22) goal += Math.sign(moved);
        cooling = 0.8;
      }
      swipe = null;
    }
    wake();
  };
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);

  // On the ring a swipe never opens an item, and a tap on one at the side brings it to the front first
  // A click from the keyboard always opens it: Firefox gives that a detail of 1 too, but no pointerType
  nav.addEventListener(
    "click",
    (e) => {
      const item = items.find(({ el }) => el.contains(e.target));
      if (!item || !stage.phone) return;
      if (open) setOpen(false);
      else if (e.detail && e.pointerType !== "" && (swiped || item !== front())) {
        e.preventDefault();
        e.stopPropagation();
        if (!swiped) {
          bring(item);
          cooling = 0.8;
        }
        swiped = false;
        wake();
      }
    },
    true,
  );

  return {
    step,
    tint,
    get pointer() {
      return pointer;
    },
    get swipe() {
      return swiped && swipe;
    },
    // Behind a page the menu is hidden. The page's item waits at the front of the ring.
    attend(link) {
      paged = !!link;
      setOpen(false);
      const item = items.find(({ el }) => el === link);
      if (item) bring(item);
    },
    resize(next) {
      stage = next;
      for (const item of items) item.width = item.el.offsetWidth;
    },
  };
};
