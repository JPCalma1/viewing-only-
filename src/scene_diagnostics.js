/**
 * Phase 26 C8 — operators see words, not internals.
 *
 * The See canvas HUD chips (`seek: …`, `mesh: …`, `exact-match only`, a bare
 * `unread`) are developer tokens. They move behind one `Diagnostics (N) ▾`
 * pill anchored where the chips used to stack — collapsed by default, so the
 * operator's canvas carries no internals, while the same chips stay one click
 * away and unchanged (same ids, same `data-see-*` attrs).
 *
 * A read that could not be read is NOT hidden: `paintSceneUnread` keeps one
 * plain sentence plus its fix button visible in the operator view — never the
 * raw token.
 *
 * Layout only: no route, gate, approval, or storage behaviour moves.
 */
import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { CANVAS_SCENE_LOADED_CLASS } from "./viewer_climb_chip_gate.js";

export const SCENE_DIAGNOSTICS_ID = "luxon-scene-diagnostics";
export const SCENE_DIAGNOSTICS_STYLE_ID = "luxon-scene-diagnostics-styles";
export const SCENE_DIAGNOSTICS_OPEN_CLASS = "luxon-scene-diagnostics-open";
export const SCENE_DIAGNOSTICS_CHIP_CLASS = "luxon-scene-diag-chip";
export const SCENE_UNREAD_ID = "luxon-scene-unread";

const CSS = `
  #${SCENE_DIAGNOSTICS_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-left-w, 0px) + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 44px);
    z-index: 4;
    font-size: var(--lux-fs-sm, 0.875rem);
  }
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #${SCENE_DIAGNOSTICS_ID} {
    display: none !important;
  }
  body.luxon-work-panel-open #${SCENE_DIAGNOSTICS_ID} {
    display: none !important;
  }
  #${SCENE_DIAGNOSTICS_ID} button {
    background: rgba(22, 25, 31, 0.85);
    color: var(--lux-text-2, #b9c1cc);
    border: 1px solid #3a4250;
    border-radius: 6px;
    padding: 3px 10px;
    font: inherit;
    font-size: var(--lux-fs-xs, 0.8rem);
    cursor: pointer;
    pointer-events: auto;
  }
  /* The internals stay one click away; the operator view shows none of them. */
  body:not(.${SCENE_DIAGNOSTICS_OPEN_CLASS}) .${SCENE_DIAGNOSTICS_CHIP_CLASS} {
    display: none !important;
  }
  #${SCENE_UNREAD_ID} {
    position: fixed;
    left: calc(var(--luxon-shell-left-w, 0px) + 8px);
    bottom: calc(var(--luxon-shell-bottom-h, 48px) + 68px);
    z-index: 5;
    max-width: min(420px, calc(100vw - var(--luxon-shell-left-w, 0px) - var(--luxon-shell-rail-w, 380px) - 56px));
    font-size: var(--lux-fs-sm, 0.875rem);
    color: var(--lux-text, #e8eaed);
    background: rgba(22, 25, 31, 0.92);
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid #6b5a2a;
  }
  body:not(.${CANVAS_SCENE_LOADED_CLASS}) #${SCENE_UNREAD_ID} {
    display: none !important;
  }
  #${SCENE_UNREAD_ID} [data-scene-unread-line] {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  }
`;

function ensureStyles(doc) {
  if (!doc?.head || doc.getElementById(SCENE_DIAGNOSTICS_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = SCENE_DIAGNOSTICS_STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function canvasParent(doc) {
  const canvas = doc.getElementById("xeokit_canvas");
  return (canvas && canvas.parentElement) || doc.body;
}

function countChips(doc) {
  try {
    return doc.querySelectorAll(`.${SCENE_DIAGNOSTICS_CHIP_CLASS}`).length;
  } catch {
    return 0;
  }
}

/** Repaint the pill's `Diagnostics (N) ▾` label from the live chip count. */
function paintToggle(doc, host) {
  const toggle = host?.querySelector("[data-scene-diagnostics-toggle]");
  if (!toggle) return;
  const open = host.getAttribute("data-open") === "1";
  toggle.textContent = `${tr("Diagnostics")} (${countChips(doc)}) ${open ? "▴" : "▾"}`;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

/**
 * The collapsed-by-default Diagnostics pill every See HUD chip hides behind.
 * @param {Document|null} doc
 * @returns {HTMLElement|null}
 */
export function mountSceneDiagnostics(doc) {
  if (!doc?.createElement) return null;
  ensureStyles(doc);
  let host = doc.getElementById(SCENE_DIAGNOSTICS_ID);
  if (host) return host;
  host = doc.createElement("div");
  host.id = SCENE_DIAGNOSTICS_ID;
  host.setAttribute("data-scene-diagnostics", "1");
  host.setAttribute("data-open", "0");
  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.setAttribute("data-scene-diagnostics-toggle", "1");
  toggle.setAttribute("aria-expanded", "false");
  toggle.title = tr("Show the scene read internals");
  toggle.addEventListener("click", () => {
    const open = host.getAttribute("data-open") === "1";
    host.setAttribute("data-open", open ? "0" : "1");
    doc.body?.classList.toggle(SCENE_DIAGNOSTICS_OPEN_CLASS, !open);
    paintToggle(doc, host);
  });
  host.appendChild(toggle);
  canvasParent(doc).appendChild(host);
  paintToggle(doc, host);
  return host;
}

/**
 * Register a HUD chip as a diagnostic: it keeps its id and attrs, but renders
 * only while the Diagnostics pill is open. Call from each chip's paint.
 * @param {Document|null} doc
 * @param {HTMLElement|null} el
 */
export function registerSceneChip(doc, el) {
  if (!el) return;
  el.classList.add(SCENE_DIAGNOSTICS_CHIP_CLASS);
  const host = mountSceneDiagnostics(doc);
  if (host) paintToggle(doc, host);
}

function unreadHost(doc) {
  ensureStyles(doc);
  let host = doc.getElementById(SCENE_UNREAD_ID);
  if (!host) {
    host = doc.createElement("div");
    host.id = SCENE_UNREAD_ID;
    host.setAttribute("data-scene-unread", "1");
    canvasParent(doc).appendChild(host);
  }
  return host;
}

/**
 * An unread read keeps its plain sentence and its fix button in the operator
 * view — the raw `unread` token stays behind Diagnostics. Pass a falsy
 * `sentence` to clear this read's line.
 * @param {Document|null} doc
 * @param {{ key: string, sentence?: string, door?: string, label?: string }} opts
 * @returns {HTMLElement|null}
 */
export function paintSceneUnread(doc, opts = {}) {
  if (!doc?.createElement) return null;
  const key = String(opts.key || "read");
  const host = unreadHost(doc);
  let line = host.querySelector(`[data-scene-unread-line="${key}"]`);
  if (!opts.sentence) {
    line?.remove();
    if (!host.childElementCount) host.remove();
    return null;
  }
  if (!line) {
    line = doc.createElement("div");
    line.setAttribute("data-scene-unread-line", key);
    host.appendChild(line);
  }
  line.replaceChildren();
  const said = doc.createElement("span");
  said.textContent = opts.sentence;
  line.appendChild(said);
  if (opts.door) {
    line.appendChild(
      pathwayButton(opts.label || tr("Open Platform Command →"), { id: opts.door }, { quiet: true, document: doc }),
    );
  }
  return line;
}

export default {
  SCENE_DIAGNOSTICS_CHIP_CLASS,
  SCENE_DIAGNOSTICS_ID,
  SCENE_DIAGNOSTICS_OPEN_CLASS,
  SCENE_UNREAD_ID,
  mountSceneDiagnostics,
  paintSceneUnread,
  registerSceneChip,
};
