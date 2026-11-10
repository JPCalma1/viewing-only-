/**
 * Formless spatial aid — thin leverage of Pascal Editor for Luxon's gap only.
 *
 * Gap filled: operators cannot *see* Formless CAD construction paths
 * (components spreading through typical construction) inside Platform Command /
 * Loop Monitor tables alone.
 *
 * Not filled: Form (STEP decomposition), Fix (placement), Pattern green,
 * ONM, POs, Withdraw. Pascal "fittings" ≠ Luxon Fix (FIT).
 *
 * No React/R3F embed — external sketch + pathways back to Luxon authority.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";

/** MIT open-source Pascal Editor — Formless spatial sketch only. */
export const FORMLESS_SPATIAL_SKETCH_URL = "https://editor.pascal.app/";

export const FORMLESS_SPATIAL_ONE_LINER =
  "Sketch Formless CAD paths in Pascal — AEP AI still owns Pattern, Form (STEP), and Fix (placement).";

export const FORMLESS_SPATIAL_HYGIENE =
  "Pascal is optional Formless visualization only. It does not mint parts, greenwash Pattern, decompose Form into STEP, or author Fix placement. Pascal MEP fittings are not AEP AI Fix (FIT).";

/**
 * @param {Window|null|undefined} [win]
 * @param {string} [url]
 * @returns {boolean}
 */
export function openFormlessSpatialSketch(win = typeof window !== "undefined" ? window : null, url = FORMLESS_SPATIAL_SKETCH_URL) {
  try {
    win?.open?.(url, "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return false;
  }
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) node.dataset[k] = String(v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * Honesty card + Pascal sketch CTA.
 * @param {HTMLElement|null} host
 * @param {{ compact?: boolean, dashboard?: boolean }} [opts]
 *   dashboard: one Pascal button only (Platform Command). Full pathways on Loop Monitor.
 */
export function renderFormlessSpatialAid(host, opts = {}) {
  if (!host) return;
  host.replaceChildren();
  host.dataset.formlessSpatialAid = "1";

  const compact = Boolean(opts.compact);
  const dashboard = Boolean(opts.dashboard);

  if (!dashboard) {
    host.appendChild(
      el("div", {
        cls: "po-odoo-head",
        text: tr("Formless spatial sketch"),
        style: compact ? "font-size:var(--lux-fs-xs, 0.8rem);margin:0 0 4px" : undefined,
      }),
    );
  }
  // One-liner always visible (incl. Platform Command dashboard) — honesty seal.
  host.appendChild(
    el("p", {
      cls: "vlink-why",
      text: tr(FORMLESS_SPATIAL_ONE_LINER),
      style: compact || dashboard ? "margin:0 0 6px;font-size:var(--lux-fs-xs, 0.8rem)" : undefined,
    }),
  );
  if (!compact && !dashboard) {
    host.appendChild(
      el("p", {
        cls: "vlink-why",
        text: tr(FORMLESS_SPATIAL_HYGIENE),
      }),
    );
  }

  const actions = el("div", {
    style: "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:2px",
  });

  const sketchBtn = el("button", {
    cls: "luxon-pathway-btn",
    text: tr("Sketch Formless paths in Pascal →"),
    dataset: { formlessSpatial: "pascal" },
  });
  sketchBtn.type = "button";
  sketchBtn.title = tr(FORMLESS_SPATIAL_HYGIENE);
  sketchBtn.addEventListener("click", () => openFormlessSpatialSketch());
  actions.appendChild(sketchBtn);

  // Platform Command keeps Loop Monitor — Formless promote must not be Pascal-only.
  // Loop Monitor itself mounts compact (no dashboard) — omit the self-yank.
  if (!compact || dashboard) {
    actions.appendChild(
      pathwayButton(tr("Promote Formless in Loop Monitor →"), { id: "loop_monitor" }, {
        quiet: Boolean(dashboard),
      }),
    );
  }
  if (!dashboard) {
    actions.appendChild(pathwayButton(tr("Open RCD (Design Intent) →"), { id: "rcd" }));
  }
  host.appendChild(actions);
}
