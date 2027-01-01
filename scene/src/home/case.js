// The voxel case in its panel. Its script loads when the panel first opens, and closing the panel frees its graphics memory.
// Until the first frame is drawn, and if anything fails, the panel shows the picture.
export const createCase = (section, status, toggle, wake) => {
  const message = section.querySelector(".message"),
    words = message.textContent;
  let closing = null, // ends the case that's open or loading
    mounted = null,
    moving = false;

  const open = async () => {
    const ending = (closing = new AbortController()),
      { signal } = ending;
    let problem = "The 3D case didn't load. Check your connection, then reload.";
    section.classList.add("loading");
    try {
      const { mountCase } = await import("/voxel-case.js");
      if (signal.aborted) return;
      problem = "The 3D case didn't start. Check that hardware acceleration is on in your browser, then reload.";
      const made = await mountCase(section, { signal, moving, toggle, scrolls: true });
      if (signal.aborted) return;
      mounted = made;
      mounted.setMoving(moving); // it may have changed while the case loaded
    } catch (error) {
      if (signal.aborted) return;
      console.warn("The voxel case could not be drawn.", error);
      ending.abort(); // frees whatever it had made
      message.textContent = status.textContent = problem;
      wake(); // there is no case to hold the alien still for
    }
    section.classList.remove("loading");
  };
  const close = () => {
    closing.abort();
    closing = mounted = null;
    message.textContent = words;
  };

  return {
    show: (wanted) => wanted !== !!closing && (wanted ? open() : close()),
    setMoving(value) {
      moving = value;
      mounted?.setMoving(value);
    },
    // Whether the case is open or loading, and hasn't failed
    get open() {
      return !!closing && !closing.signal.aborted;
    },
  };
};
