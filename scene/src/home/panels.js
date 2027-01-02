// The pages. A menu item is a link to a section's address, such as #roadmap, and the address says which page is open.
// So Back, Forward and a reload need nothing else, and without this script the same links run down one plain page.
import { undoable } from "./escape.js";

export const createPanels = (hero, changed) => {
  const frame = document.querySelector("#panel"),
    sections = [...frame.querySelectorAll("section")],
    links = [...document.querySelectorAll('#menu a[href^="#"]')];
  let open, // null once the alien has been shown, and nothing before that
    depth = 0, // how many entries back in the history the alien is, or 0 if it isn't there
    pointed = false; // the page was opened with a mouse or a finger
  const linkTo = (section) => links.find(({ hash }) => hash === `#${section?.id}`);

  const turnTo = (section) => {
    const last = open;
    open = section;
    if (open === (last ?? null)) return;
    if (open) {
      // A new entry has no state yet. A page from the alien is one step from it, and each page after that is one more.
      if (!history.state) history.replaceState({ depth: last ? depth && depth + 1 : +(last === null) }, "");
      depth = history.state.depth;
    }
    for (const link of links) link.toggleAttribute("aria-current", link === linkTo(open));
    linkTo(open)?.setAttribute("aria-current", "true");
    // A page that's closing keeps its words while it fades
    if (open) for (const section of sections) section.hidden = section !== open;
    frame.inert = !open;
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
  const show = () => turnTo(sections.find(({ id }) => `#${id}` === location.hash) ?? null);
  // Goes back to the alien, so that Back doesn't open the page again. A page loaded at its own address has no alien to go
  // back to, and gets a new entry. The page closes at once, because the browser takes a moment to go back.
  const close = () => {
    if (!open) return;
    const steps = history.state?.depth;
    turnTo(null);
    if (steps && steps < history.length) history.go(-steps);
    else history.pushState(null, "", location.pathname + location.search);
  };

  const closer = document.createElement("button");
  closer.type = "button";
  closer.className = "closer";
  closer.setAttribute("aria-label", "Close page");
  closer.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closer.addEventListener("click", close);
  frame.before(closer); // outside the page's box, which scrolls, and drawn in its corner
  for (const section of sections) section.hidden = true; // or the browser may fetch the pictures in them
  frame.tabIndex = 0; // so that the keyboard can scroll it
  frame.inert = true;
  frame.setAttribute("role", "region");

  // A click on the background closes the page. A drag that starts or ends in the box doesn't.
  let outside = false;
  const isOutside = ({ target, clientX, clientY }) =>
    !!open &&
    [target, document.elementFromPoint(clientX, clientY)].every(
      (el) => hero.contains(el) && !el.closest("a, button, .listing"),
    );
  addEventListener("pointerdown", (e) => (outside = isOutside(e)));
  addEventListener("click", (e) => outside && isOutside(e) && close());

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
