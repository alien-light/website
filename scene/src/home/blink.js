// A lizard's blink. Left alone, the alien blinks every 10 to 30 seconds, either up and down or sideways.
const CLOSE = 0.1,
  HOLD = 0.06,
  OPEN = 0.26,
  SECOND_EYE = 0.03;
const smooth = (t) => t * t * (3 - 2 * t);
const lid = (t) =>
  t <= 0 || t >= CLOSE + HOLD + OPEN
    ? 0
    : t < CLOSE
      ? smooth(t / CLOSE)
      : t < CLOSE + HOLD
        ? 1
        : 1 - smooth((t - CLOSE - HOLD) / OPEN);

export const createBlink = (scene) => {
  const nap = () => 10 + Math.random() * 20;
  let wait = nap(),
    since = null;
  return {
    disturb: () => {
      wait = nap();
    },
    step(dt) {
      if (since === null) {
        if ((wait -= dt) > 0) return;
        since = 0;
        scene.upright = Math.random() < 0.5;
      }
      since += dt;
      scene.lids = [lid(since), lid(since - SECOND_EYE)];
      if (since > CLOSE + HOLD + OPEN + SECOND_EYE) {
        since = null;
        wait = nap();
      }
    },
  };
};
