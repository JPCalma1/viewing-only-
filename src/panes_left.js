/**
 * Three-pane layout, phase 2 — the left pane's lower section (THREE_PANE_LAYOUT.md §3 Left).
 *
 * Lazy, loaded by panes_layout.js only when the layout is on. Adds ONE section after the stage list
 * inside `.spine-nav-host` (a new node; nothing is moved): This bid, More (the existing panel menu,
 * placed beside the left pane) and the way back to the standard layout (pre-mortem P8). The section is
 * hidden inline and shown only by the panes stylesheet, so below 1280px or in spine it is never seen.
 * Navigation only: no counts, no status, no new data.
 */
import { tr } from "./i18n.js";
import { JOURNEY_BOOK_HREF } from "./journey_book_href.js";
import { activateWayfindingBid, readRecentBids, recordRecentBid } from "./project_wayfinding.js";
import { pathwayButton } from "./pathway_button.js";
import { SHELL_LAYOUT_KEY, SHELL_SPINE } from "./shell_pref.js";
import { releaseForeignSnapshot } from "./stale_bid_snapshot.js";
import { bidContext, bidLabel } from "./state/stores.js";

export const PANES_LEFT_ATTR = "data-panes-left";
/** On <html> while the panel menu was opened from the left pane, so it opens beside it. */
export const PANES_MENU_ATTR = "data-panes-menu";

/** The keys the stage list acts on anywhere in its host (`makeNavKeydown`); every other key still bubbles. */
const STAGE_NAV_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/**
 * Mount once the spine's stage list exists, however late it mounts (review: a slow spine chunk must
 * still get the way back). With a finite `timeoutMs`, resolves null after it.
 * @param {Document} [doc]
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<HTMLElement|null>}
 */
export function mountPanesLeft(doc = document, { timeoutMs = Infinity } = {}) {
  return new Promise((resolve) => {
    let done = false;
    let observer = null;
    let timer = null;
    const finish = (value) => {
      if (done) return;
      done = true;
      observer?.disconnect();
      if (timer) clearTimeout(timer);
      resolve(value);
    };
    const tryMount = () => {
      const host = doc.querySelector('.luxon-shell-root[data-spine="1"] .spine-nav-host');
      if (!host) return false;
      finish(_mount(doc, host));
      return true;
    };
    if (tryMount()) return;
    observer = new MutationObserver(() => void tryMount());
    observer.observe(doc.body || doc.documentElement, { childList: true, subtree: true });
    if (Number.isFinite(timeoutMs)) timer = setTimeout(() => finish(null), timeoutMs);
  });
}

function _mount(doc, host) {
  const existing = host.querySelector(`[${PANES_LEFT_ATTR}]`);
  if (existing) return existing;
  const section = doc.createElement("section");
  section.setAttribute(PANES_LEFT_ATTR, "");
  section.setAttribute("aria-label", tr("This bid"));
  section.style.display = "none";

  const heading = doc.createElement("span");
  heading.dataset.panesBidHeading = "";
  heading.textContent = tr("This bid");
  const label = doc.createElement("span");
  label.dataset.panesBidLabel = "";
  const bidSlot = doc.createElement("div");
  bidSlot.dataset.panesBid = "";
  const recentBox = doc.createElement("div");
  recentBox.dataset.panesRecentBids = "1";
  recentBox.hidden = true;
  bidSlot.append(heading, label, recentBox);

  let door = null;
  const paintBid = (value) => {
    releaseForeignSnapshot();
    const name = String(value || "").trim();
    label.textContent = name || tr("No bid open");
    door?.remove();
    door = pathwayButton(tr(name ? "Switch bid →" : "Open a bid — Versions →"), { id: "versions" }, { quiet: true, document: doc });
    door.addEventListener("click", () => {
      releaseForeignSnapshot({ notify: true });
    });
    bidSlot.insertBefore(door, recentBox);
    const open = bidContext.get();
    if (open) recordRecentBid(open);
    const others = readRecentBids().filter((item) => item.label !== name);
    recentBox.replaceChildren();
    if (!others.length) {
      recentBox.hidden = true;
      return;
    }
    recentBox.hidden = false;
    const recentHeading = doc.createElement("span");
    recentHeading.dataset.panesRecentHeading = "";
    recentHeading.textContent = tr("Recent on this device");
    recentBox.appendChild(recentHeading);
    for (const item of others.slice(0, 3)) {
      const jump = doc.createElement("button");
      jump.type = "button";
      jump.className = "luxon-pathway-btn luxon-pathway-btn--quiet";
      jump.dataset.panesRecentBid = item.prefix;
      jump.textContent = `${item.label} →`;
      jump.addEventListener("click", () => activateWayfindingBid(item));
      recentBox.appendChild(jump);
    }
  };
  bidLabel.subscribe(paintBid);

  // Same quiet look as the bid door above (its styles are in by now); one yellow stays Suggested next.
  const QUIET = "luxon-pathway-btn luxon-pathway-btn--quiet";
  const more = doc.createElement("button");
  more.type = "button";
  more.className = QUIET;
  more.dataset.panesMore = "";
  more.setAttribute("aria-expanded", "false");
  more.textContent = tr("More");
  more.addEventListener("click", (e) => {
    // The menu closes on an outside click: this click must not reach that handler.
    e.stopPropagation();
    const launcher = doc.querySelector(".luxon-drawer-launcher");
    if (!(launcher instanceof HTMLElement)) return;
    doc.documentElement.setAttribute(PANES_MENU_ATTR, "left");
    launcher.click();
  });
  const flyout = doc.querySelector(".luxon-drawer-flyout");
  if (flyout) {
    const sync = () => {
      const open = flyout.dataset.open === "true";
      more.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) return;
      const fromLeft = doc.documentElement.getAttribute(PANES_MENU_ATTR) === "left";
      doc.documentElement.removeAttribute(PANES_MENU_ATTR);
      if (!fromLeft) return;
      // The menu returns focus to its header button; opened from More, it comes back to More. Checked
      // after the menu's own close handlers ran; a panel that took focus keeps it.
      queueMicrotask(() => {
        if (doc.activeElement === doc.querySelector(".luxon-drawer-launcher")) more.focus({ preventScroll: true });
      });
    };
    new MutationObserver(sync).observe(flyout, { attributes: true, attributeFilter: ["data-open"] });
  }

  const help = pathwayButton(tr("Help & Organization Manual"), { id: "help" }, { quiet: true, document: doc });
  help.dataset.panesHelp = "";

  const book = doc.createElement("a");
  book.className = QUIET;
  book.dataset.panesJourneyBook = "";
  book.dataset.role = "welcome-journey-book";
  book.href = JOURNEY_BOOK_HREF;
  book.target = "_blank";
  book.rel = "noopener";
  book.textContent = tr("Journey Book (GitBook) ↗");

  const exit = doc.createElement("button");
  exit.type = "button";
  exit.className = QUIET;
  exit.dataset.panesExit = "";
  exit.textContent = tr("Use the standard layout");
  exit.addEventListener("click", () => {
    try {
      // Panes is the default: the way back is saved, or the next visit lands in panes again (P8).
      doc.defaultView?.localStorage?.setItem(SHELL_LAYOUT_KEY, SHELL_SPINE);
    } catch {
      /* storage blocked: loading ?shell=spine saves the choice anyway */
    }
    try {
      const url = new URL(doc.defaultView.location.href);
      url.searchParams.set("shell", SHELL_SPINE);
      doc.defaultView.location.assign(url.toString());
    } catch {
      /* the URL stays; ?shell=spine still works by hand */
    }
  });

  // The stage list switches stages on these keys anywhere in its host; they stay here. Escape and the
  // global shortcuts still reach the document (P12).
  section.addEventListener("keydown", (e) => {
    if (STAGE_NAV_KEYS.has(e.key)) e.stopPropagation();
  });

  section.append(bidSlot, more, help, book, exit);
  host.appendChild(section);
  // Sprint 6: lazy-load the Deterministic Control surface above More and Help & Organization Manual.
  void import("./panes_left_control.js")
    .then((m) => m.mountPanesLeftControl(section, { document: doc }))
    .catch(() => {
      /* the bid slot and More still work */
    });
  return section;
}
