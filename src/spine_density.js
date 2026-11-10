/**
 * In-bid chrome density helpers (UAT #7 / #13).
 *
 * Keeps frozen spine_shell.js thin: co-pilot collapse + overflow menu for
 * Settings / Classic layout live here so the primary command bar stays
 * Add data · Ask AI only.
 */

import { tr } from "./i18n.js";
import { ensureSosPathVisibilityStyles } from "./spine_sos_visibility.js";

export const COPILOT_OPEN_KEY = "luxon.spine.copilot.open.v1";

const STYLE_ID = "lux-spine-density-styles";
const CSS = `
  .luxon-shell-root[data-spine="1"] .spine-copilot[data-collapsed="1"] {
    width: 40px;
    min-width: 40px;
    overflow: hidden;
  }
  .luxon-shell-root[data-spine="1"] .spine-copilot[data-collapsed="1"]
    > :not(.spine-copilot-toggle) {
    display: none !important;
  }
  .spine-copilot-toggle {
    flex: 0 0 auto;
    align-self: stretch;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    transform: rotate(180deg);
    margin: 0 0 8px;
    padding: 10px 4px;
    border-radius: 6px;
    border: 1px solid var(--lux-border, #3a3f48);
    background: var(--lux-surface-raised, #1f232b);
    color: var(--lux-text, #e8eaed);
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
    cursor: pointer;
  }
  .spine-copilot:not([data-collapsed="1"]) .spine-copilot-toggle {
    writing-mode: horizontal-tb;
    transform: none;
    align-self: flex-end;
    padding: 4px 10px;
  }
  .spine-chrome-more {
    position: relative;
    flex: 0 0 auto;
    margin-left: 4px;
  }
  .spine-chrome-more > summary {
    list-style: none;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid var(--lux-border, #3a3f48);
    background: var(--lux-surface-raised, #1f232b);
    color: var(--lux-text-2, #b9c1cc);
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    font-weight: 600;
  }
  .spine-chrome-more > summary::-webkit-details-marker { display: none; }
  .spine-chrome-more[open] > summary {
    border-color: var(--lux-move, #4a90e2);
    color: #fff;
  }
  .spine-chrome-more-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    z-index: 20;
    min-width: 160px;
    padding: 6px;
    border-radius: 8px;
    border: 1px solid var(--lux-border, #3a3f48);
    background: var(--lux-surface-raised, #1f232b);
    box-shadow: 0 8px 24px rgba(0,0,0,0.45);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .spine-chrome-more-menu button {
    appearance: none;
    text-align: left;
    cursor: pointer;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--lux-text, #e8eaed);
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    padding: 6px 8px;
  }
  .spine-chrome-more-menu button:hover {
    background: rgba(74, 144, 226, 0.18);
  }
  /* UAT #23 — keep Add data / Ask AI from collapsing away on small laptops */
  .luxon-shell-root[data-spine="1"] .spine-cmd-host {
    flex: 0 0 auto;
  }
  @media (max-width: 719px) {
    .luxon-shell-root[data-spine="1"] .spine-cmd {
      padding: 4px 7px;
      font-size: var(--lux-fs-xs, 0.8rem);
    }
  }
`;

function _ensureStyles(doc) {
  if (!doc) return;
  ensureSosPathVisibilityStyles(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const s = doc.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(s);
}

function _readOpen(storage) {
  try {
    const v = storage?.getItem?.(COPILOT_OPEN_KEY);
    if (v == null) return false; // default collapsed in-bid
    return v === "1" || v === "true";
  } catch {
    return false;
  }
}

function _writeOpen(storage, open) {
  try {
    storage?.setItem?.(COPILOT_OPEN_KEY, open ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/**
 * Collapse the spine co-pilot by default; Ask AI / toggle expands it.
 * @param {HTMLElement} copilot
 * @param {{ document?: Document, storage?: Storage|null }} [opts]
 * @returns {{ expand: () => void, collapse: () => void, dispose: () => void }}
 */
export function installCopilotCollapse(copilot, opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const storage =
    opts.storage !== undefined
      ? opts.storage
      : typeof localStorage !== "undefined"
        ? localStorage
        : null;
  if (!copilot || !doc) {
    return { expand() {}, collapse() {}, dispose() {} };
  }
  _ensureStyles(doc);

  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.className = "spine-copilot-toggle";
  toggle.dataset.spineCopilotToggle = "";

  function apply(open) {
    if (open) {
      copilot.removeAttribute("data-collapsed");
      toggle.textContent = tr("Hide feedback");
      toggle.title = tr("Collapse product feedback");
      toggle.setAttribute("aria-expanded", "true");
    } else {
      copilot.setAttribute("data-collapsed", "1");
      toggle.textContent = tr("Feedback");
      toggle.title = tr("Open product feedback");
      toggle.setAttribute("aria-expanded", "false");
    }
    _writeOpen(storage, open);
  }

  const expand = () => apply(true);
  const collapse = () => apply(false);

  toggle.addEventListener("click", () => {
    const open = copilot.getAttribute("data-collapsed") === "1";
    apply(open);
  });

  copilot.insertBefore(toggle, copilot.firstChild);
  apply(_readOpen(storage));

  // Global hook for surfaces that still need to expand the feedback rail.
  try {
    window.__luxonExpandCopilot = expand;
  } catch {
    /* ignore */
  }

  return {
    expand,
    collapse,
    dispose() {
      try {
        if (window.__luxonExpandCopilot === expand) delete window.__luxonExpandCopilot;
      } catch {
        /* ignore */
      }
      toggle.remove();
      copilot.removeAttribute("data-collapsed");
    },
  };
}

/** Expand co-pilot if the density helper installed a hook. */
export function expandSpineCopilot() {
  try {
    window.__luxonExpandCopilot?.();
  } catch {
    /* ignore */
  }
}

/**
 * Overflow menu for demoted chrome (Settings + Classic layout).
 * @param {object} opts
 * @param {HTMLElement} opts.cmdHost
 * @param {{ run?: Function }} opts.registry
 * @param {() => void} [opts.onExitToClassic]
 * @param {Document} [opts.document]
 * @returns {{ dispose: () => void }}
 */
export function installChromeOverflow({
  cmdHost,
  registry,
  onExitToClassic,
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!cmdHost || !doc) return { dispose() {} };
  _ensureStyles(doc);

  const details = doc.createElement("details");
  details.className = "spine-chrome-more";
  details.dataset.spineChromeMore = "";

  const summary = doc.createElement("summary");
  summary.textContent = tr("More");
  summary.title = tr("Settings and layout");
  details.appendChild(summary);

  const menu = doc.createElement("div");
  menu.className = "spine-chrome-more-menu";
  menu.setAttribute("role", "menu");

  const settings = doc.createElement("button");
  settings.type = "button";
  settings.dataset.command = "openSettings";
  settings.textContent = tr("Settings");
  settings.addEventListener("click", () => {
    details.open = false;
    try {
      registry?.run?.("openSettings");
    } catch {
      /* ignore */
    }
  });
  menu.appendChild(settings);

  if (typeof onExitToClassic === "function") {
    const exit = doc.createElement("button");
    exit.type = "button";
    exit.dataset.spineExit = "";
    exit.textContent = tr("Classic layout");
    exit.title = tr("Switch back to the classic dock layout");
    exit.addEventListener("click", () => {
      details.open = false;
      try {
        onExitToClassic();
      } catch {
        /* ignore */
      }
    });
    menu.appendChild(exit);
  }

  details.appendChild(menu);
  cmdHost.appendChild(details);

  return {
    dispose() {
      details.remove();
    },
  };
}
