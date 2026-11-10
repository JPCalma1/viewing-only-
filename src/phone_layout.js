/**
 * Phone layout (WAY_FORWARD §26 C4) — at a phone width the spine's floating
 * surfaces stop colliding:
 *
 *   * What's next leads the chrome (the one move reads first).
 *   * The canvas/loop chips leave the stage card alone and wrap in a band
 *     below it instead of painting over it (the 18px slivers in the §26a
 *     screenshot).
 *   * The stage card reserves the band and stays clear of the collapsed
 *     co-pilot strip.
 *
 * The disclaimer's own one-line rule lives in public/shell.css with the rest
 * of the banner; the chrome/disclaimer/rail height tokens are measured by
 * spine_sos_visibility.js observers (wired in spine_runtime_next.js).
 */
import { tr } from "./i18n.js";
import { CANVAS_CHIP_IDS } from "./viewer_climb_chip_gate.js";
import { PHONE_SHEET_CSS, installPhoneSheets } from "./phone_sheet_layout.js";

export const PHONE_STYLE_ID = "luxon-phone-layout";
export const PHONE_MAX_PX = 719;
export const PHONE_BAND_ID = "luxon-phone-chips";
const PHONE_BAND_H = "--luxon-phone-chips-h";

/** Body-fixed chips that cover the stage card on a phone (loop legend rides inside the HUD). */
const PHONE_CHIP_IDS = Object.freeze([
  ...CANVAS_CHIP_IDS,
  "luxon-scene-state-hud",
  "scene_proposal_glance",
  "luxon-scene-stale-zone",
  "luxon-loop-hud",
  "luxon_owner_step_chip",
]);

export const PHONE_CSS = `
@media (max-width: ${PHONE_MAX_PX}px) {
  /* C4: What's next leads the chrome — the one move reads first. */
  .luxon-shell-root[data-spine="1"] .spine-next-host {
    order: -1;
    flex: 1 1 100%;
    max-width: none;
  }
  /* The stage card leaves the collapsed co-pilot its whole strip. */
  .luxon-shell-root[data-spine="1"] .spine-stages {
    width: min(100%, calc(100vw - 64px)) !important;
  }
  /* ...and stops above the chips band instead of under it. */
  .luxon-shell-root[data-spine="1"] .spine-stages {
    bottom: calc(var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px)) + var(${PHONE_BAND_H}, 0px) + var(--luxon-shell-gutter, 12px)) !important;
  }
  #${PHONE_BAND_ID} {
    position: fixed;
    /* The three-pane census pins new floating chrome to --luxon-shell-left-w;
       it is 0 below panes' 1280px floor, so this stays the gutter on a phone. */
    left: calc(var(--luxon-shell-left-w, 0px) + var(--luxon-shell-gutter, 12px));
    right: calc(40px + var(--luxon-shell-gutter, 12px)); /* the collapsed co-pilot keeps its strip */
    bottom: calc(var(--luxon-shell-bottom-h, var(--luxon-shell-strip-h, 40px)) + 4px);
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 6px;
    max-height: 34vh;
    overflow: auto;
    pointer-events: auto;
    box-sizing: border-box;
  }
  #${PHONE_BAND_ID}[hidden] {
    display: none !important;
  }
  .spine-pane #luxon-scene-unread {
    position: static;
    max-width: 100%;
    flex-shrink: 0;
  }
  /* Band members stop floating: their own styles pin them left of the stage
     card's old right edge, which is what overlapped the card. */
  #${PHONE_BAND_ID} > * {
    position: static !important;
    left: auto !important;
    right: auto !important;
    top: auto !important;
    bottom: auto !important;
    max-width: 100% !important;
  }
  #${PHONE_BAND_ID} { max-height: 96px; }
}
${PHONE_SHEET_CSS}`;

function isPhone(win) {
  try {
    return Boolean(win) && win.innerWidth < 720;
  } catch {
    return false;
  }
}

/**
 * Move the floating chips into the wrap band at phone width and restore them
 * to <body> when the viewport grows past it. Re-runs on resizes and catches
 * chips mounted later via a body MutationObserver.
 * @param {Document} [doc]
 * @returns {() => void} dispose
 */
export function installPhoneLayout(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || !doc.body) return () => {};
  if (!doc.getElementById(PHONE_STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = PHONE_STYLE_ID;
    style.textContent = PHONE_CSS;
    doc.head.appendChild(style);
  }
  const win = doc.defaultView;
  const band = doc.createElement("div");
  band.id = PHONE_BAND_ID;
  band.setAttribute("aria-label", tr("Scene diagnostics"));
  band.hidden = true;
  /** Chips currently parked in the band, in order, for restore. */
  const parked = [];
  let unreadParent = null;
  let unreadNext = null;

  const syncBandHeight = () => {
    const h = !band.hidden && band.offsetHeight > 0 ? `${Math.ceil(band.offsetHeight)}px` : "0px";
    if (doc.body.style.getPropertyValue(PHONE_BAND_H) !== h) {
      doc.body.style.setProperty(PHONE_BAND_H, h);
    }
  };

  const sync = () => {
    const phone = isPhone(win);
    const chips = PHONE_CHIP_IDS.map((id) => doc.getElementById(id)).filter(Boolean);
    const unread = doc.getElementById("luxon-scene-unread");
    const pane = doc.querySelector('.spine-pane:not([hidden])');
    const unreadFollowsPane = Boolean(unread && phone && pane && !doc.querySelector('[data-model-less-summary]'));
    if (unreadFollowsPane) {
      if (!unreadParent) {
        unreadParent = unread.parentElement;
        unreadNext = unread.nextSibling;
      }
      if (unread.parentElement !== pane) pane.appendChild(unread);
    } else if (unreadParent) {
      if (unread?.closest('.spine-pane')) unreadParent.insertBefore(unread, unreadNext?.parentNode === unreadParent ? unreadNext : null);
      unreadParent = null;
    }
    if (phone && chips.length) {
      if (!band.parentElement) doc.body.appendChild(band);
      for (const el of chips) {
        if (el.parentElement !== band) band.appendChild(el);
        if (!parked.includes(el)) parked.push(el);
      }
      if (band.hidden) band.hidden = false;
    } else {
      for (const el of [...parked]) {
        if (el.parentElement === band) doc.body.appendChild(el);
      }
      parked.length = 0;
      if (!band.hidden) band.hidden = true;
    }
    syncBandHeight();
  };

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncBandHeight) : null;
  ro?.observe(band);
  const mo = typeof MutationObserver !== "undefined"
    ? new MutationObserver(() => sync())
    : null;
  mo?.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  win?.addEventListener?.("resize", sync);
  sync();
  const disposeSheets = installPhoneSheets(doc);
  return () => {
    disposeSheets();
    ro?.disconnect();
    mo?.disconnect();
    const unread = doc.getElementById("luxon-scene-unread");
    if (unreadParent && unread?.closest('.spine-pane')) unreadParent.insertBefore(unread, unreadNext?.parentNode === unreadParent ? unreadNext : null);
    win?.removeEventListener?.("resize", sync);
    for (const el of [...parked]) {
      if (el.parentElement === band) doc.body.appendChild(el);
    }
    parked.length = 0;
    band.remove();
    doc.body.style.removeProperty(PHONE_BAND_H);
  };
}
