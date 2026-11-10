/**
 * Decision Space empty face — Runtime OK honesty when fabrication inputs
 * are empty (not a runtime failure). Keeps decision_space_panel thin.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { appendStoppedMe } from "./stopped_me.js";
import { EVENT_CATCH_ABSENT } from "./event_catch_talk.js";
import { WAIT_TICKET_VERSIONS_LABEL } from "./process_vocabulary.js";
import {
  emptyFabricationInputs,
  emptyInputsHonestyLine,
} from "./empty_inputs_clearance.js";
import { paintVacant } from "./ui/vacant.js";

/**
 * @param {string} prefix
 * @param {(path: string, init?: RequestInit) => Promise<Response|null>} gatewayFetch
 * @returns {Promise<boolean>} true when loop_context proves empty parts bank
 */
export async function decisionSpaceEmptyFabrication(prefix, gatewayFetch) {
  const pfx = String(prefix || "").trim();
  if (!pfx || typeof gatewayFetch !== "function") return false;
  try {
    const r = await gatewayFetch("/v1/runtime/tools/call", {
      method: "POST",
      body: JSON.stringify({
        tool: "loop_context",
        args: { key_prefix: pfx },
      }),
    });
    if (!r || r.status === 404 || !r.ok) return false;
    const body = await r.json();
    if (!body || body.status !== "ok") return false;
    return emptyFabricationInputs(body.output || null);
  } catch {
    return false;
  }
}

/**
 * Paint empty decision list + optional Runtime OK + pathways (no dead end).
 * @param {HTMLElement} body
 * @param {{
 *   el: (tag: string, opts?: object, children?: unknown[]) => HTMLElement,
 *   roleIsOperator?: boolean,
 *   emptyFab?: boolean,
 *   document?: Document,
 * }} opts
 */
export function appendDecisionSpaceEmpty(body, opts = {}) {
  if (!body || typeof opts.el !== "function") return;
  const doc = opts.document || body.ownerDocument || document;
  const emptyMsg = opts.roleIsOperator
    ? tr("No decisions yet — Interpret a kind above. Opening a detail doesn't approve anything.")
    : tr("No decisions for this bid yet. Opening a detail doesn't approve anything.");
  const vacant = paintVacant({
    does: emptyMsg,
    next: opts.emptyFab ? emptyInputsHonestyLine() : EVENT_CATCH_ABSENT,
    basis: opts.emptyFab ? "fabrication inputs vacant" : "honest vacant",
    pathway: opts.emptyFab
      ? [
          pathwayButton("Clear open Form · Formless · Fix work on Platform Command →", { id: "manufacturing" }, {
            primary: true,
            document: doc,
          }),
          pathwayButton("Open Versions →", { id: "versions" }, { document: doc }),
        ]
      : [
          pathwayButton(WAIT_TICKET_VERSIONS_LABEL, { id: "versions" }, {
            primary: true,
            document: doc,
          }),
        ],
    document: doc,
  });
  if (vacant) {
    if (opts.emptyFab) {
      const nxt = vacant.querySelector("[data-vacant-next]");
      if (nxt) nxt.setAttribute("data-empty-inputs-honesty", "1");
    }
    vacant.appendChild(
      pathwayButton("Open Vendor Links →", { id: "vendor_links" }, { document: doc }),
    );
    vacant.appendChild(
      pathwayButton("Open the design-intent pack →", { id: "rcd" }, { document: doc }),
    );
    body.appendChild(vacant);
  }
  // The honest empty asks one question back — aggregate, no name (FRICTION_EVIDENCE.md v3).
  appendStoppedMe(body, {
    face: opts.emptyFab ? "decision_space_empty_inputs" : "decision_space_empty",
    panel: "step_decisions",
    document: doc,
  });
}
