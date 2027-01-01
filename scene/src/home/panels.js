// The panels. A menu item is a link to a section's address, such as #roadmap, and the address says which panel is open.
// So Back, Forward and a reload need nothing else, and without this script the same links run down a plain page.
import { undoable } from "./escape.js";

export const createPanels = (changed) => {
  const frame = document.querySelector("#panel"),
    sections = [...frame.querySelectorAll("section")],
    links = [...document.querySelectorAll('#menu a[href^="#"]')];
  let open = null;
  const linkTo = (section) => links.find(({ hash }) => hash === `#${section?.id}`);

  const show = () => {
    const last = open;
    open = sections.find(({ id }) => `#${id}` === location.hash) ?? null;
    if (open === last) return;
    for (const link of links) link.toggleAttribute("aria-current", link === linkTo(open));
    linkTo(open)?.setAttribute("aria-current", "true");
    // A panel that's closing keeps its words while it fades
    if (open) for (const section of sections) section.hidden = section !== open;
    frame.classList.toggle("open", !!open);
    frame.inert = !open;
    undoable(close, !!open);
    changed(linkTo(open));
    if (open) {
      frame.setAttribute("aria-label", open.querySelector("h2").textContent);
      frame.scrollTop = 0;
      frame.focus({ preventScroll: true });
    } else linkTo(last)?.focus({ preventScroll: true });
  };
  const close = () => {
    history.pushState(null, "", location.pathname + location.search);
    show();
  };

  const closer = document.createElement("button");
  closer.type = "button";
  closer.className = "closer";
  closer.setAttribute("aria-label", "Close panel");
  closer.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closer.addEventListener("click", close);
  frame.prepend(closer);
  for (const section of sections) section.hidden = true; // or the browser may fetch the pictures in them
  frame.tabIndex = -1;
  frame.inert = true;
  frame.setAttribute("role", "region");

  addEventListener("hashchange", show);
  // Choosing the open item again goes back into its panel
  for (const link of links)
    link.addEventListener("click", () => link === linkTo(open) && frame.focus({ preventScroll: true }));

  return {
    show,
    close,
    get open() {
      return !!open;
    },
  };
};
