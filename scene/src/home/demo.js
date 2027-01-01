// The demo: the load climbs from idle to full, holds, and falls back, like `alien-light run --simulate-load rise` but quicker
const load = (t) => (t < 1 ? 0 : t < 6 ? (t - 1) / 5 : t < 7.5 ? 1 : Math.max(0, 1 - (t - 7.5) / 3));

export const createDemo = (button, status, wake) => {
  let time = null;
  const set = (value, message) => {
    time = value;
    button.setAttribute("aria-pressed", time !== null);
    status.textContent = message;
    wake();
  };
  const stop = (message) => time !== null && set(null, message);
  button.addEventListener("click", () =>
    time === null
      ? set(0, "The demo is running. The load climbs from idle to full, then falls back.")
      : stop("The demo has stopped."),
  );
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") stop("The demo has stopped.");
  });
  return {
    get running() {
      return time !== null;
    },
    step(dt) {
      time += dt;
      const now = load(time);
      if (time > 11.5) stop("The demo has finished.");
      return now;
    },
  };
};
