// What Escape undoes: the most recent thing that's still on, one a press
const stack = [];

export const undoable = (stop, on) => {
  const at = stack.indexOf(stop);
  if (at >= 0) stack.splice(at, 1);
  if (on) stack.push(stop);
};
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !e.repeat) stack.at(-1)?.();
});
