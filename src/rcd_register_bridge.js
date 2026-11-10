/**
 * Master Drawing & Model Register — short bridge in the RCD panel.
 * Unites RCD¹ (CAD reference packages) with RCD² / STEP / FIT production.
 * Doctrine: app/docs/MASTER_DRAWING_MODEL_REGISTER.md — no fake APPROVED chips.
 *
 * Rows are derived from live signals (`register_trace.js`): present / partial /
 * missing / unknown, each with the panel that authors it.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { deriveRegisterTrace, nextRegisterGap, summarizeRegisterTrace } from "./register_trace.js";

/** @type {ReadonlyArray<{ code: string, label: string, side: "rcd1"|"step"|"rcd2" }>} */
export const REGISTER_PACKAGE_ROWS = Object.freeze([
  Object.freeze({ code: "BL-001", label: "Baseline Layout (plans)", side: "rcd1" }),
  Object.freeze({ code: "REF-001", label: "Reference Elevation", side: "rcd1" }),
  Object.freeze({ code: "SITE-001", label: "Site Condition Screening", side: "rcd1" }),
  Object.freeze({ code: "MAT-001", label: "Material Compliance", side: "rcd1" }),
  Object.freeze({ code: "SEC-00X", label: "Section Standards (wall/roof/floor)", side: "rcd1" }),
  Object.freeze({ code: "STEP-00X", label: "STEP File (module family)", side: "step" }),
  Object.freeze({ code: "FIT-00X", label: "Production Fitting (joints)", side: "rcd2" }),
]);

const STATE_MARK = Object.freeze({
  present: "●",
  partial: "◐",
  missing: "○",
  unknown: "·",
});

const STATE_COLOR = Object.freeze({
  present: "var(--lux-go, #5ec06d)",
  partial: "var(--lux-warn, #e0b341)",
  missing: "#9a9da6",
  unknown: "#6f7681",
});

function stateLabel(state) {
  if (state === "present") return tr("in this baseline");
  if (state === "partial") return tr("started");
  if (state === "missing") return tr("not authored yet");
  return tr("no reading yet");
}

/**
 * @param {HTMLElement} parent
 * @param {{
 *   document?: Document,
 *   pathwayButton?: typeof pathwayButton,
 *   rcd?: object|null,
 *   sosLadder?: object|null,
 * }} [opts]
 * @returns {HTMLElement|null}
 */
export function mountRcdRegisterBridge(parent, opts = {}) {
  if (!parent) return null;
  const doc = opts.document || parent.ownerDocument || document;
  const mkPath = typeof opts.pathwayButton === "function" ? opts.pathwayButton : pathwayButton;
  const rows = deriveRegisterTrace({ rcd: opts.rcd, sosLadder: opts.sosLadder });
  const sum = summarizeRegisterTrace(rows);

  const details = doc.createElement("details");
  details.className = "rcd-register-bridge";
  details.dataset.rcdRegisterBridge = "1";
  details.style.cssText =
    "margin:8px 0 12px;padding:8px 10px;border:1px solid var(--lux-border,#3a3f48);" +
    "border-radius:8px;background:rgba(0,0,0,0.18)";

  const summary = doc.createElement("summary");
  summary.style.cssText = "cursor:pointer;font-weight:700;font-size:var(--lux-fs-xs, 0.8rem)";
  summary.textContent = `${tr("Drawing and model register — the bid and the site rows")} · ${sum.present}/${sum.total}`;
  details.appendChild(summary);

  const lead = doc.createElement("p");
  lead.className = "rcd-register-bridge__lead";
  lead.style.cssText = "margin:8px 0 6px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45;color:#c8d0da";
  lead.textContent = tr(
    "This register is the design intent and the site conditions, in one list. Drawings, then STEP modules, then fittings on every site row. One package, not two products.",
  );
  details.appendChild(lead);

  const list = doc.createElement("ul");
  list.dataset.registerTrace = "1";
  list.style.cssText =
    "margin:0 0 8px;padding-left:14px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.5;color:#c8d0da;list-style:none";
  for (const row of rows) {
    const li = doc.createElement("li");
    li.dataset.registerCode = row.code;
    li.dataset.registerState = row.state;
    const mark = doc.createElement("span");
    mark.style.cssText = `color:${STATE_COLOR[row.state] || STATE_COLOR.unknown};margin-right:6px`;
    mark.textContent = STATE_MARK[row.state] || STATE_MARK.unknown;
    li.appendChild(mark);
    const sideLabel =
      row.side === "rcd1"
        ? tr("Design intent")
        : row.side === "step"
          ? tr("STEP file")
          : tr("Site row");
    li.appendChild(
      doc.createTextNode(
        `${row.code} — ${tr(row.label)} · ${sideLabel} · ${stateLabel(row.state)}`,
      ),
    );
    // Derived detail (counts / Ready X/Y) — data, not a translatable literal.
    li.title = row.detail;
    list.appendChild(li);
  }
  details.appendChild(list);

  const gap = nextRegisterGap(rows);
  const tip = doc.createElement("p");
  tip.className = "rcd-ingest-hint";
  tip.style.margin = "0 0 8px";
  tip.textContent = gap
    ? `${tr("Next link in the chain")}: ${gap.code} — ${gap.detail}`
    : tr(
        "Section junction needs every package: grids/levels (BL/REF/SITE) + build-up (MAT/SEC) + fabricatable geometry (STEP) + joints (FIT). Linked To = layout_key / family bind — not invented room grids.",
      );
  details.appendChild(tip);

  const paths = doc.createElement("div");
  paths.className = "rcd-pathways";
  paths.appendChild(mkPath(tr("Request reprocess / Open in Versions →"), { id: "versions" }));
  paths.appendChild(mkPath(tr("Open STEP library →"), { id: "components" }));
  paths.appendChild(mkPath(tr("Open Loop Monitor →"), { id: "loop_monitor" }));
  details.appendChild(paths);

  parent.appendChild(details);
  return details;
}
