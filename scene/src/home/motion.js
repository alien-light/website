// Everything that moves goes through here. The page sleeps once nothing has anywhere left to go.
export const motion = { awake: false, instant: false };

export const ease = (value, target, rate, dt) => {
  const next = motion.instant ? target : target + (value - target) * Math.exp(-rate * dt);
  if (Math.abs(target - next) < 0.002) return target;
  motion.awake = true;
  return next;
};
