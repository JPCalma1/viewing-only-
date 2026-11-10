/**
 * Teaching overlay lane — first-session cards (SOS primer) must not become
 * a second right rail over Chat, RCD, or the 3D canvas.
 *
 * Contract:
 *   · Prefer the Understand spine pane (in-flow, scrollable).
 *   · Fallback float sits in the canvas corridor (clears copilot + dock).
 *   · Yield while a floating (non-rehosted) work panel is open.
 *   · Do this / pathway click dismisses the card (acting = got it).
 *   · Never a nuclear z-index — spine tabs / Menu stay above.
 */

export const TEACHING_OVERLAY_CLASS = "luxon-teaching-overlay";
export const TEACHING_DOCKED_CLASS = "luxon-teaching-overlay--docked";
export const WORK_PANEL_OPEN_CLASS = "luxon-work-panel-open";
export const TEACHING_STYLE_ID = "luxon-teaching-overlay-styles";

const WORK_PANEL_IDS = Object.freeze(["help_panel", "side_panel", "bid_panel"]);

export const TEACHING_OVERLAY_CSS = `
  .${TEACHING_OVERLAY_CLASS} {
    position: fixed;
    right: calc(var(--luxon-shell-rail-w, 380px) + var(--luxon-shell-gutter, 12px) + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 12px);
    z-index: 45;
    box-sizing: border-box;
    width: min(320px, calc(100vw - var(--luxon-shell-rail-w, 380px) - min(420px, 34vw) - 48px));
    max-height: min(38vh, calc(100vh - var(--luxon-float-top, 80px) - var(--luxon-shell-bottom-h, 48px) - 24px));
    overflow-x: hidden;
    overflow-y: auto;
  }
  .${TEACHING_OVERLAY_CLASS}.${TEACHING_DOCKED_CLASS} {
    position: relative !important;
    right: auto !important;
    bottom: auto !important;
    left: auto !important;
    top: auto !important;
    z-index: auto !important;
    width: auto !important;
    max-width: none !important;
    max-height: min(42vh, 22rem);
    margin: 0 0 10px;
    flex: 0 0 auto;
  }
  body.${WORK_PANEL_OPEN_CLASS} .${TEACHING_OVERLAY_CLASS} {
    display: none !important;
  }
`;

/**
 * @param {Document|null|undefined} doc
 * @returns {boolean}
 */
export function ensureTeachingOverlayStyles(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.head || doc.getElementById(TEACHING_STYLE_ID)) return false;
  const style = doc.createElement("style");
  style.id = TEACHING_STYLE_ID;
  style.textContent = TEACHING_OVERLAY_CSS;
  doc.head.appendChild(style);
  return true;
}

/**
 * Understand pane — SOS teaching belongs with the RCD glance, not the canvas.
 * @param {Document|null|undefined} doc
 * @returns {HTMLElement|null}
 */
export function findTeachingDock(doc) {
  if (!doc?.querySelector) return null;
  try {
    return doc.querySelector(
      '.luxon-shell-root[data-spine="1"] .spine-pane[data-stage="understand"]',
    );
  } catch {
    return null;
  }
}

/**
 * @param {HTMLElement} root
 * @param {Document} doc
 * @returns {"docked"|"float"|"none"}
 */
export function placeTeachingOverlay(root, doc) {
  if (!root || !doc) return "none";
  root.classList.add(TEACHING_OVERLAY_CLASS);
  const dock = findTeachingDock(doc);
  if (dock) {
    root.classList.add(TEACHING_DOCKED_CLASS);
    const after = dock.querySelector("[data-spine-rcd-host]");
    if (after && after.parentElement === dock) after.after(root);
    else if (root.parentElement !== dock) dock.insertBefore(root, dock.firstChild);
    return "docked";
  }
  root.classList.remove(TEACHING_DOCKED_CLASS);
  if (root.parentElement !== doc.body) doc.body.appendChild(root);
  return "float";
}

/**
 * @param {Element|null|undefined} el
 * @returns {boolean}
 */
export function isFloatingWorkPanel(el) {
  if (!(el instanceof Element)) return false;
  if (!el.classList.contains("visible")) return false;
  if (el.classList.contains("spine-rehosted")) return false;
  if (el.closest(".spine-pane")) return false;
  if (el.closest(".spine-copilot")) return false;
  const id = el.id || "";
  return /_panel$/.test(id) || WORK_PANEL_IDS.includes(id);
}

/**
 * @param {Document|null|undefined} doc
 * @returns {boolean}
 */
export function anyFloatingWorkPanel(doc) {
  if (!doc?.querySelectorAll) return false;
  try {
    for (const el of doc.querySelectorAll("[id$='_panel'], #help_panel, #side_panel, #bid_panel")) {
      if (isFloatingWorkPanel(el)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * @param {Document|null|undefined} doc
 * @returns {boolean}
 */
export function syncWorkPanelOpenFlag(doc) {
  if (!doc?.body) return false;
  const open = anyFloatingWorkPanel(doc);
  doc.body.classList.toggle(WORK_PANEL_OPEN_CLASS, open);
  return open;
}

/**
 * @param {Document} doc
 * @param {(open: boolean) => void} [onChange]
 * @returns {() => void}
 */
export function watchWorkPanels(doc, onChange) {
  if (!doc?.body) return () => {};
  const win = doc.defaultView || (typeof window !== "undefined" ? window : null);
  let raf = 0;
  const tick = () => {
    raf = 0;
    const open = syncWorkPanelOpenFlag(doc);
    try {
      onChange?.(open);
    } catch {
      /* best-effort */
    }
  };
  const schedule = () => {
    if (!win?.requestAnimationFrame) {
      tick();
      return;
    }
    if (raf) return;
    raf = win.requestAnimationFrame(tick);
  };
  tick();
  const mo = new MutationObserver(schedule);
  mo.observe(doc.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
    childList: true,
  });
  return () => {
    mo.disconnect();
    if (raf && win?.cancelAnimationFrame) win.cancelAnimationFrame(raf);
  };
}

/**
 * Re-place once the spine Understand pane appears (primer often mounts first).
 * @param {Document} doc
 * @param {() => void} place
 * @returns {() => void}
 */
export function watchTeachingDock(doc, place) {
  if (!doc?.body || typeof place !== "function") return () => {};
  try {
    place();
  } catch {
    /* best-effort */
  }
  if (findTeachingDock(doc)) return () => {};
  const mo = new MutationObserver(() => {
    if (!findTeachingDock(doc)) return;
    try {
      place();
    } catch {
      /* best-effort */
    }
    mo.disconnect();
  });
  mo.observe(doc.body, { childList: true, subtree: true });
  return () => mo.disconnect();
}

/**
 * Acting on a Do-this pathway dismisses the teaching card.
 * @param {HTMLElement} root
 * @param {() => void} dismiss
 * @returns {() => void}
 */
export function bindPathwayDismiss(root, dismiss) {
  if (!root || typeof dismiss !== "function") return () => {};
  const onClick = (event) => {
    const t = event?.target;
    if (t && typeof t.closest === "function" && t.closest(".luxon-pathway-btn")) {
      dismiss();
    }
  };
  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
