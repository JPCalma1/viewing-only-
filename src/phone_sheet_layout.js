/**
 * Phone sheets (sprint "One bid, one truth, anywhere", PR2 — tester at 390×844).
 *
 * At a phone width the spine's floating chrome shared one strip and the
 * drawer panels floated over the stage card, the diagnostic chips and the
 * co-pilot column. Here every band gets its own row and every drawer panel
 * opens as one full-width sheet:
 *
 *   header → timeline → spine chrome (measured) → Disclaimer → Bind rail →
 *   view toolbar → stage card / sheet → Platform Command dock.
 *
 *   * The stage tabs stay one row and scroll inside themselves — the page
 *     never clips them.
 *   * A drawer panel is a full-width sheet with its own scroll between the
 *     bands and the dock; what it covers (stage card, chips band, co-pilot
 *     column, after-open banner) steps out of the way while it is open.
 *   * Two sheets never stack: the one opened last is in front.
 *
 * CSS first; the script only measures the chrome (its height token was the
 * 128px first-paint fallback on a phone, so the Disclaimer and the Bind rail
 * painted on top of the chrome) and marks the front sheet. Desktop is
 * untouched — every rule sits inside the phone media query. No static
 * imports: this rides phone_layout.js's lazy chunk and the entry stays put.
 */

/** Same breakpoint as `PHONE_MAX_PX` in phone_layout.js. */
export const PHONE_SHEET_MAX_PX = 719;
const SPINE = '.luxon-shell-root[data-spine="1"]';
const BODY = `body.has-shell.has-spine:has(${SPINE})`;
/** A drawer panel that floats (not docked into the stage pane). */
const SHEET = ':is(#luxon_legacy_panels > [id$="_panel"], #help_panel).visible:not(.spine-rehosted)';
export const PHONE_SHEET_FRONT_ATTR = "data-phone-sheet-front";

export const PHONE_SHEET_CSS = `
@media (max-width: ${PHONE_SHEET_MAX_PX}px) {
  /* The view toolbar gets its own band under the Bind rail. */
  ${BODY} {
    --luxon-phone-toolbar-h: 0px;
  }
  ${BODY}:has(#luxon-runtime-toolbar) {
    --luxon-phone-toolbar-h: 44px;
  }
  ${BODY} {
    --luxon-float-top: calc(
      var(--luxon-shell-header-h) + var(--luxon-shell-timeline-h)
      + var(--luxon-spine-chrome-h, 128px)
      + var(--luxon-shell-disclaimer-offset, 0px)
      + var(--luxon-tuesday-rail-h, 0px)
      + var(--luxon-phone-toolbar-h, 0px)
    );
  }
  ${BODY} #luxon-tuesday-rail {
    top: calc(var(--luxon-float-top) - var(--luxon-tuesday-rail-h, 0px) - var(--luxon-phone-toolbar-h, 0px)) !important;
  }
  ${BODY} #luxon-runtime-toolbar {
    position: fixed !important;
    top: calc(var(--luxon-float-top) - var(--luxon-phone-toolbar-h, 0px) + 4px) !important;
    left: 8px !important;
    right: 8px !important;
    width: auto !important;
    max-width: none !important;
    max-height: 36px;
    transform: none !important;
    flex-wrap: nowrap !important;
    justify-content: flex-start !important;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    /* No blur: a filtered toolbar would trap its fixed More menu inside the scroll. */
    backdrop-filter: none !important;
    background: #1b1e25 !important;
    box-sizing: border-box;
  }
  /* Its More menu drops inside the screen, not off the right edge. */
  ${BODY} #luxon-runtime-toolbar .lux-toolbar-tools-more:not([open]) > .lux-toolbar-tools-menu {
    display: none !important;
  }
  ${BODY} #luxon-runtime-toolbar .lux-toolbar-tools-more[open] > .lux-toolbar-tools-menu {
    position: fixed !important;
    top: var(--luxon-float-top) !important;
    right: 8px !important;
    left: auto !important;
  }
  /* The stage tabs: one row that scrolls inside itself. */
  ${SPINE} .spine-tablist {
    flex-wrap: nowrap !important;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    max-width: 100%;
  }
  ${SPINE} .spine-tablist > .spine-tab {
    flex: 0 0 auto;
  }
  /* Every floating drawer panel is one full-width sheet with its own scroll. The :not(#id)
     outranks per-panel desktop rules (Decision Space's own phone strip) without a new list. */
  body.has-shell:not(#luxon-phone-sheet-rank) ${SHEET} {
    position: fixed !important;
    left: var(--luxon-shell-left-w, 0px) !important; /* 0 below panes' floor: full width on a phone */
    right: 0 !important;
    top: var(--luxon-float-top) !important;
    bottom: var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px)) !important;
    width: auto !important;
    min-width: 0 !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    margin: 0 !important;
    transform: none !important;
    overflow: auto !important;
    overscroll-behavior: contain;
    box-sizing: border-box !important;
    border-radius: 0 !important;
    z-index: 101 !important;
  }
  /* What a sheet covers steps out of the way while it is open. */
  body.has-shell:has(${SHEET}) :is(${SPINE} .spine-stages, ${SPINE} .spine-copilot, #luxon-phone-chips, #ops_after_open_banner, #luxon_owner_step_chip) {
    visibility: hidden !important;
  }
  /* Two sheets never stack: the one opened last is in front. */
  body.has-shell:has(${SHEET}[${PHONE_SHEET_FRONT_ATTR}]) ${SHEET}:not([${PHONE_SHEET_FRONT_ATTR}]) {
    visibility: hidden !important;
  }
}
`;

/**
 * Measure the spine chrome on a phone and mark the sheet opened last.
 * @param {Document|null} [doc]
 * @returns {() => void} dispose
 */
export function installPhoneSheets(doc = typeof document !== "undefined" ? document : null) {
  const win = doc?.defaultView;
  if (!doc?.body || !win) return () => {};
  const phone = () => {
    try {
      return win.innerWidth <= PHONE_SHEET_MAX_PX;
    } catch {
      return false;
    }
  };
  let watched = null;
  /** Same token and targets as spine_sos_visibility.syncSpineChromeHeight (body + shell root). */
  const syncChrome = () => {
    if (!phone() || !watched) return;
    const h = `${Math.max(38, Math.ceil(watched.getBoundingClientRect().height || watched.offsetHeight || 0))}px`;
    const root = watched.closest(".luxon-shell-root");
    for (const el of [doc.body, root]) {
      if (el && el.style.getPropertyValue("--luxon-spine-chrome-h") !== h) el.style.setProperty("--luxon-spine-chrome-h", h);
    }
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncChrome) : null;
  const watchChrome = () => {
    const chrome = doc.querySelector(`${SPINE} .spine-chrome`);
    if (!chrome || chrome === watched) return;
    if (watched) ro?.unobserve(watched);
    watched = chrome;
    ro?.observe(chrome);
    syncChrome();
  };
  const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(watchChrome) : null;
  mo?.observe(doc.body, { childList: true, subtree: true });
  watchChrome();

  const front = (id) => {
    const el = doc.getElementById(String(id || "").endsWith("_panel") ? String(id) : `${id}_panel`);
    if (!el) return;
    for (const old of doc.querySelectorAll(`[${PHONE_SHEET_FRONT_ATTR}]`)) {
      if (old !== el) old.removeAttribute(PHONE_SHEET_FRONT_ATTR);
    }
    el.setAttribute(PHONE_SHEET_FRONT_ATTR, "1");
  };
  const unsub = win.eventBus?.subscribe?.("request:open_panel", (payload) => front(payload?.id));
  win.addEventListener("resize", syncChrome);
  return () => {
    ro?.disconnect();
    mo?.disconnect();
    win.removeEventListener("resize", syncChrome);
    if (typeof unsub === "function") unsub();
    for (const el of doc.querySelectorAll(`[${PHONE_SHEET_FRONT_ATTR}]`)) el.removeAttribute(PHONE_SHEET_FRONT_ATTR);
  };
}
