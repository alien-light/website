// The pages. A menu item is a link to a section's address, such as #roadmap, and the address says which page is open.
// So Back, Forward and a reload need nothing else, and without this script the same links run down one plain page.
import { undoable } from "./escape.js";

export const createPanels = (tools, changed) => {
  const frame = document.querySelector("#panel"),
    sections = [...frame.querySelectorAll("section")],
    links = [...document.querySelectorAll('#menu a[href^="#"]')];
  let open = null,
    pointed = false; // the page was opened with a mouse or a finger
  const linkTo = (section) => links.find(({ hash }) => hash === `#${section?.id}`);

  const show = () => {
    const last = open;
    open = sections.find(({ id }) => `#${id}` === location.hash) ?? null;
    if (open === last) return;
    for (const link of links) link.toggleAttribute("aria-current", link === linkTo(open));
    linkTo(open)?.setAttribute("aria-current", "true");
    // A page that's closing keeps its words while it fades
    if (open) for (const section of sections) section.hidden = section !== open;
    frame.inert = !open;
    closer.hidden = !open;
    undoable(close, !!open);
    changed(linkTo(open));
    if (open) {
      frame.setAttribute("aria-label", open.querySelector("h2").textContent);
      frame.scrollTop = 0;
      frame.focus({ preventScroll: true });
    } else {
      // After a mouse or a finger the item shows no mark, even if Escape closed the page
      linkTo(last)?.focus({ preventScroll: true, ...(pointed && { focusVisible: false }) });
      pointed = false;
    }
  };
  const close = () => {
    history.pushState(null, "", location.pathname + location.search);
    show();
  };

  const closer = document.createElement("button");
  closer.type = "button";
  closer.className = "closer";
  closer.setAttribute("aria-label", "Close page");
  closer.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closer.addEventListener("click", close);
  closer.hidden = true;
  tools.append(closer); // in the corner
  for (const section of sections) section.hidden = true; // or the browser may fetch the pictures in them
  frame.tabIndex = 0; // so that the keyboard can scroll it
  frame.inert = true;
  frame.setAttribute("role", "region");

  addEventListener("hashchange", show);
  // Choosing the open item again goes back into its page. Following the link would take the focus off it.
  for (const link of links)
    link.addEventListener("click", (e) => {
      pointed = !!e.pointerType; // a key gives none
      if (link !== linkTo(open)) return;
      e.preventDefault();
      frame.focus({ preventScroll: true });
    });

  return {
    show,
    close,
    get open() {
      return !!open;
    },
  };
};
