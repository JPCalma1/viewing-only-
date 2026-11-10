// Search the existing destinations; routing, permissions and bid context stay owned by drawer.
import { bidLabel } from "./state/stores.js";
import { openBidMenuLabel } from "./state/open_snapshot.js";

const mounted = new WeakMap();

export function openDrawerNavigation({ flyout, launcher, close, tr }) {
  if (!flyout.isConnected || flyout.dataset.open !== "true") return;
  let tools = mounted.get(flyout);
  if (!tools) {
    tools = mountNavigation({ flyout, launcher, close, tr });
    mounted.set(flyout, tools);
  }
  tools.open();
}

function mountNavigation({ flyout, launcher, close, tr }) {
  // UX PUSH 2 — Menu stays operable by thumb: 44px rows and search on touch.
  const style = document.createElement("style");
  style.textContent = `
    .luxon-drawer-flyout[data-searchable] { position: fixed; inset: auto; margin: 0; width: min(22rem, calc(100vw - 24px)); min-width: 0; box-sizing: border-box; overflow: hidden; }
    .luxon-drawer-search { display: grid; gap: .45rem; padding: .45rem; flex: none; }
    .luxon-drawer-search label { font-size: var(--lux-fs-sm, 0.875rem); font-weight: 600; color: #e8eaed; }
    .luxon-drawer-search input { box-sizing: border-box; width: 100%; min-height: 2.5rem; background: #12151b; color: #e8eaed; border: 1px solid #748194; border-radius: 5px; padding: .5rem; font: inherit; }
    .luxon-drawer-search input:focus-visible { outline: 2px solid #4a90e2; outline-offset: 2px; }
    .luxon-drawer-location { color: #bac5d4; font-size: var(--lux-fs-xs, 0.8rem); overflow-wrap: anywhere; }
    .luxon-drawer-items { overflow-y: auto; min-height: 0; padding: .15rem; }
    .luxon-drawer-flyout [hidden], .luxon-drawer-flyout .luxon-search-hidden { display: none !important; }
    .luxon-drawer-flyout[data-searchable] button[data-drawer-toggle] { min-height: 2.5rem; white-space: normal; }
    .luxon-drawer-empty { padding: .6rem; color: #bac5d4; font-size: var(--lux-fs-xs, 0.8rem); }
    @media (pointer: coarse) {
      .luxon-drawer-flyout[data-searchable] button[data-drawer-toggle],
      .luxon-drawer-search input { min-height: 44px; }
    }
  `;
  flyout.appendChild(style);
  const items = document.createElement("div");
  items.className = "luxon-drawer-items";
  items.setAttribute("role", "menu");
  items.setAttribute("aria-label", tr("Menu"));
  for (const child of [...flyout.children]) if (child !== style) items.appendChild(child);
  flyout.dataset.searchable = "true";
  if (typeof flyout.showPopover === "function") flyout.setAttribute("popover", "manual");
  flyout.setAttribute("role", "dialog");
  flyout.setAttribute("aria-label", tr("Menu"));
  launcher.setAttribute("aria-haspopup", "dialog");
  const header = document.createElement("div");
  header.className = "luxon-drawer-search";
  const label = document.createElement("label");
  label.textContent = tr("Find a workspace");
  const search = document.createElement("input");
  search.type = "search";
  search.setAttribute("aria-label", tr("Find a workspace"));
  label.appendChild(search);
  const location = document.createElement("div");
  location.className = "luxon-drawer-location";
  header.append(label, location);
  const empty = document.createElement("div");
  empty.className = "luxon-drawer-empty";
  empty.setAttribute("role", "status");
  empty.textContent = tr("No matching workspace. Clear the search or open More panels.");
  flyout.append(header, items, empty);
  const buttons = () => [...items.querySelectorAll("[data-drawer-toggle]")];
  const visible = () => [...items.querySelectorAll("button")].filter(button => !button.hidden && !button.disabled && !button.classList.contains("luxon-search-hidden") && getComputedStyle(button).display !== "none");
  function filter() {
    const words = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    for (const button of buttons()) {
      const text = `${button.textContent} ${button.title} ${button.dataset.drawerToggle}`.toLocaleLowerCase();
      button.classList.toggle("luxon-search-hidden", !words.every(word => text.includes(word)));
      button.tabIndex = -1;
    }
    let group;
    for (const child of items.children) {
      if (child.classList.contains("luxon-drawer-group")) { group = child; group.classList.add("luxon-search-hidden"); }
      else if (child.matches("[data-drawer-toggle]") && visible().includes(child) && group) group.classList.remove("luxon-search-hidden");
    }
    empty.hidden = visible().some(button => button.matches("[data-drawer-toggle]"));
    const more = items.querySelector("#luxon-day-one-more-panels");
    if (more) { more.setAttribute("role", "menuitem"); more.tabIndex = -1; }
  }
  new MutationObserver(filter).observe(items, { subtree: true, attributes: true, attributeFilter: ["hidden", "style"] });
  search.addEventListener("input", filter);
  items.addEventListener("click", () => queueMicrotask(filter));
  flyout.addEventListener("keydown", event => {
    const candidates = visible();
    const index = candidates.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (search.value) { search.value = ""; filter(); search.focus(); }
      else { close(); launcher.focus({ preventScroll: true }); }
    } else if (["ArrowDown", "ArrowUp"].includes(event.key) && candidates.length) {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? (index + 1) % candidates.length : (index < 0 ? candidates.length - 1 : (index + candidates.length - 1) % candidates.length);
      candidates[next].focus();
    } else if (index >= 0 && ["Home", "End"].includes(event.key)) {
      event.preventDefault();
      candidates[event.key === "Home" ? 0 : candidates.length - 1].focus();
    } else if (event.key === "Enter" && event.target === search) {
      event.preventDefault();
      candidates[0]?.click();
    } else if (event.key === "Tab") {
      if (event.target === search && !event.shiftKey && candidates.length) {
        event.preventDefault(); candidates[0].focus();
      } else if (index >= 0 && event.shiftKey) {
        event.preventDefault(); search.focus();
      } else {
        close(); launcher.focus({ preventScroll: true });
        if (event.shiftKey) event.preventDefault();
      }
    }
  });
  // Preserve later registrations without duplicating any route or event listener.
  new MutationObserver(records => {
    let added = false;
    for (const record of records) for (const node of record.addedNodes) {
      if (node instanceof HTMLElement && node.matches("[data-drawer-toggle], #luxon-day-one-more-panels")) { items.appendChild(node); added = true; }
    }
    if (added) filter();
    if (flyout.dataset.open !== "true") {
      if (flyout.contains(document.activeElement)) launcher.focus({ preventScroll: true });
      flyout.hidePopover?.();
    }
  }).observe(flyout, { childList: true, attributes: true, attributeFilter: ["data-open"] });
  function position() {
    const anchor = launcher.getBoundingClientRect();
    const width = flyout.getBoundingClientRect().width;
    const top = Math.max(8, Math.min(anchor.bottom + 6, window.innerHeight - 160));
    flyout.style.left = `${Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12))}px`;
    flyout.style.top = `${top}px`;
    flyout.style.maxHeight = `${Math.min(512, window.innerHeight - top - 12)}px`;
  }
  window.addEventListener("resize", () => { if (flyout.isConnected && flyout.dataset.open === "true") position(); });
  return {
    open() {
      search.value = "";
      filter();
      const active = buttons().find(button => button.classList.contains("is-active"));
      // An open unapproved review is named as one (PHASE_40 §4), never as a plain bid.
      const currentBid = openBidMenuLabel(String(bidLabel.get() || "").trim());
      location.textContent = active
        ? (currentBid ? `${tr("Current workspace")}: ${active.textContent} · ${currentBid}` : `${tr("Current workspace")}: ${active.textContent}`)
        : (currentBid ? `${tr("Choose a workspace to continue.")} (${currentBid})` : tr("Choose a workspace to continue."));
      // Keep the popup inside the viewport even when the operating header wraps.
      flyout.showPopover?.();
      position();
      items.scrollTop = 0;
      search.focus({ preventScroll: true });
    },
  };
}
