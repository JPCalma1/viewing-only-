/**
 * Show a catalogued next step — plain message + amber action button.
 * Amber = “your move” (easy to spot vs blue pathways).
 */

import { tr } from "../i18n.js";
import { pathwayButton } from "../pathway_button.js";
import { noteFriction } from "../friction_evidence.js";
import { getNextStep } from "./catalog.js";

/**
 * @param {HTMLElement} host
 * @param {{
 *   id: string,
 *   message?: string,
 *   cls?: string,
 *   document?: Document,
 *   primary?: boolean,
 * }} opts
 * @returns {HTMLElement|null}
 */
export function showNextStep(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const step = getNextStep(opts.id);
  // Friction evidence: every catalogued stuck-moment paint is one aggregate
  // count (FRICTION_EVIDENCE.md) — best-effort, never blocks the paint.
  noteFriction(`stuck:${String(opts.id || "unknown")}`);
  // §28 R1 — a stuck-moment card reports itself to the feed under its own surface:
  // Platform Command counts it beside Failures today, never in it (Phase 40 1.1).
  try {
    void import("../viewer_failures.js").then((m) =>
      m.reportViewerFailure({
        surface: "next_step",
        reason: String(opts.message || (step && step.message) || opts.id || "unknown"),
        file: String(opts.id || ""),
      }),
    );
  } catch {
    /* the report never disturbs the card it reports */
  }

  host.replaceChildren();
  const classes = ["luxon-next-step"];
  if (opts.cls) classes.push(opts.cls);
  host.className = classes.join(" ");

  const badge = doc.createElement("span");
  badge.className = "luxon-next-step__label";
  badge.textContent = tr("Next step");
  host.appendChild(badge);

  if (!step) {
    host.appendChild(
      doc.createTextNode(
        tr("Unknown next step — open Help or report this id: {id}.").replace(
          "{id}",
          String(opts.id || ""),
        ),
      ),
    );
    host.appendChild(doc.createTextNode(" "));
    host.appendChild(
      pathwayButton(tr("Open Help →"), { id: "help" }, {
        document: doc,
        next: true,
      }),
    );
    host.dataset.nextStep = String(opts.id || "unknown");
    return host;
  }

  host.dataset.nextStep = step.id;
  host.dataset.fixIn = step.fixIn;

  const msg = opts.message != null ? String(opts.message) : step.message;
  const msgEl = doc.createElement("div");
  msgEl.textContent = tr(msg);
  host.appendChild(msgEl);

  const actions = doc.createElement("div");
  actions.appendChild(
    pathwayButton(tr(step.button), { id: step.panelId }, {
      document: doc,
      next: opts.primary !== false,
      quiet: opts.primary === false,
    }),
  );
  if (step.otherPanelId && step.otherButton) {
    actions.appendChild(
      pathwayButton(tr(step.otherButton), { id: step.otherPanelId }, {
        document: doc,
        quiet: true,
      }),
    );
  }
  host.appendChild(actions);
  return host;
}
