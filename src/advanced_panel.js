/**
 * Advanced-settings gate for the left Parameter Box (UAT cleanup).
 *
 * User testing: "left panel is overwhelming … hide advance panel left side,
 * looks intimidating for 1st time users, instead show 'advance setting'
 * button". The STEP fabricator parameters (tolerance class, geometric
 * policy, scope hints, custom JSON) are operator-grade controls a first-time
 * user never needs, so the whole box now collapses to a single "Advanced
 * settings" button by default. One click expands the full form; the choice
 * is remembered per browser so a power user only opens it once.
 *
 * Works in both shells: the classic left dock and the spine "Bring in" pane
 * both host the same `[data-shell-region="param"]` node — we collapse its
 * children, not the region itself, so re-hosting is unaffected.
 */

import { makeButton } from "./ui/buttons.js";
import { tr } from "./i18n.js";

/** localStorage key remembering whether the advanced panel is expanded. */
export const ADVANCED_PANEL_KEY = "luxon.advancedPanel.open.v1";

const STYLE_ID = "lux-advanced-panel-styles";
const TOGGLE_ROW_CLASS = "lux-advanced-toggle-row";

const CSS = `
  /* Collapsed: everything in the param region hides except the toggle row. */
  [data-shell-region="param"][data-lux-advanced="collapsed"]
    > :not(.${TOGGLE_ROW_CLASS}) {
    display: none !important;
  }
  /* Collapsed region shrinks to the toggle instead of holding the full
     dock height (classic shell pins a tall height on the region). */
  .luxon-shell-root [data-shell-region="param"][data-lux-advanced="collapsed"] {
    height: auto;
    max-height: none;
    min-height: 0;
  }
  .${TOGGLE_ROW_CLASS} {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .${TOGGLE_ROW_CLASS} .lux-btn {
    flex: 0 0 auto;
  }
  .${TOGGLE_ROW_CLASS} .lux-advanced-caption {
    font-size: var(--lux-fs-xs, 0.8rem);
    color: var(--lux-text-faint, #8a9099);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

function _defaultStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function _ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const s = doc.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(s);
}

/**
 * Read the persisted expanded/collapsed preference. Default: collapsed.
 * @param {Storage|null} [storage]
 * @returns {boolean} true when the advanced panel should start expanded
 */
export function isAdvancedPanelOpen(storage = _defaultStorage()) {
  try {
    return storage?.getItem?.(ADVANCED_PANEL_KEY) === "1";
  } catch {
    return false;
  }
}

/** Persist the expanded/collapsed preference (best-effort). */
export function setAdvancedPanelOpen(open, storage = _defaultStorage()) {
  try {
    storage?.setItem?.(ADVANCED_PANEL_KEY, open ? "1" : "0");
  } catch {
    /* preference is a nicety, never fatal */
  }
}

/**
 * Install the collapse-behind-a-button behaviour on the param region.
 * Call AFTER `mountParameterBox` (the box clears the region on mount).
 * Idempotent per region.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.regionEl  the `[data-shell-region="param"]` node
 * @param {Storage|null} [opts.storage] injectable for tests
 * @param {Document} [opts.document]    injectable for tests
 * @returns {{ setOpen: (open: boolean) => void } | null}
 */
export function installAdvancedPanelToggle({
  regionEl,
  storage = _defaultStorage(),
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!regionEl || !doc) return null;
  if (regionEl.querySelector(`.${TOGGLE_ROW_CLASS}`)) return null;
  _ensureStyles(doc);

  const row = doc.createElement("div");
  row.className = TOGGLE_ROW_CLASS;

  let open = isAdvancedPanelOpen(storage);

  const btn = makeButton({
    label: tr("STEP fab settings (advanced)"),
    variant: "secondary",
    title: tr(
      "Optional STEP fabrication parameters (tolerance, material, handoff). Not for Open STP / 3D preview — use Versions → Open for that.",
    ),
    document: doc,
  });
  if (!btn) return null;
  btn.dataset.role = "advanced-settings-toggle";
  btn.setAttribute("aria-expanded", open ? "true" : "false");

  const caption = doc.createElement("span");
  caption.className = "lux-advanced-caption";
  caption.textContent = tr("Not for Open STP — fab parameters only");

  function apply() {
    regionEl.dataset.luxAdvanced = open ? "open" : "collapsed";
    btn.textContent = open
      ? tr("Hide STEP fab settings")
      : tr("STEP fab settings (advanced)");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    caption.hidden = open;
  }

  btn.addEventListener("click", () => {
    open = !open;
    setAdvancedPanelOpen(open, storage);
    apply();
  });

  row.appendChild(btn);
  row.appendChild(caption);
  regionEl.insertBefore(row, regionEl.firstChild);
  apply();

  return {
    setOpen(next) {
      open = Boolean(next);
      setAdvancedPanelOpen(open, storage);
      apply();
    },
  };
}
