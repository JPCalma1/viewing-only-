/**
 * RCD vacuum receipt — what the machine filled, what stays yours.
 *
 * Field UAT D3b / D3c (FIELD_UAT_2026_09_01.md): users could not tell
 * whether the vacuum worked. When `state.read` is present (ONE_EXPERIENCE G2)
 * the receipt projects that as-of read — it does not invent a second extract
 * or proposal count from `loop_context`. Glance fills only when state is
 * absent. Feed-gate quarantine still rides the glance when present.
 *
 * Never invented: no state and no ledger ⇒ Request reprocess in Versions
 * writes it. Counts only, never a percent. RCD² C/W/F is authored; the line
 * says so every time so "back to manual" is never a surprise.
 */

import { tr } from "./i18n.js";
import {
  fetchLoopContext,
  lastIngestEtl,
  noteIngestEtlFromLoopContext,
} from "./loop_context_client.js";
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { paintStateRead, stateReadPresent } from "./state_read_face.js";
import { paintCatchJoinOn } from "./tuesday_rail_catch_join.js";

export const RCD_CATCH_JOIN_ID = "luxon-rcd-catch-join";

function paintRcdCatch(host, state, opts = {}) {
  return paintCatchJoinOn(host, state, {
    id: RCD_CATCH_JOIN_ID,
    role: "rcd-catch-join",
    document: opts.document,
  });
}

export const RCD_VACUUM_RECEIPT_ABSENT =
  "No vacuum receipt yet — Request reprocess in Versions writes it (upload alone does not).";

export const RCD_VACUUM_RECEIPT_READING = "Reading this bid's vacuum receipt.";

export const RCD_VACUUM_RECEIPT_ABSENT_LABEL = "Request reprocess in Versions →";

export const RCD_VACUUM_RECEIPT_FROM_STATE = "counts are the Read line";

export const RCD_VACUUM_RCD2_LINE = "RCD² C/W/F stays yours (authored).";

export const RCD_VACUUM_NO_PROPOSALS =
  "no RCD¹ proposals — extract reads PDF notes + tables, not STP · CAD";

function _quarantineBit(glance) {
  const quarantined = Number(glance?.quarantined) || 0;
  if (!(quarantined > 0)) return { quarantined: 0, text: "" };
  const reasons = Object.entries(glance.gate_reasons || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 2)
    .map(([k]) => k)
    .join(" · ");
  return {
    quarantined,
    text: `${tr("{n} refused at the feed gate").replace("{n}", String(quarantined))}${reasons ? ` (${reasons})` : ""}`,
  };
}

/**
 * @param {object|null|undefined} glance  ingest_etl glance (present === true)
 * @param {{ read?: { present?: boolean } }|null|undefined} [state]
 * @returns {{ present: boolean, text: string, proposals: number|null, fromState?: boolean }}
 */
export function vacuumReceiptView(glance, state) {
  if (stateReadPresent(state)) {
    const q = _quarantineBit(glance && glance.present ? glance : null);
    const parts = [tr(RCD_VACUUM_RECEIPT_FROM_STATE)];
    if (q.text) parts.push(q.text);
    parts.push(tr(RCD_VACUUM_RCD2_LINE));
    return {
      present: true,
      text: `${tr("Vacuum receipt")} — ${parts.join(" · ")}`,
      proposals: null,
      quarantined: q.quarantined,
      fromState: true,
    };
  }
  const g = glance && typeof glance === "object" && glance.present ? glance : null;
  if (!g) return { present: false, text: tr(RCD_VACUUM_RECEIPT_ABSENT), proposals: null };
  const files = Number(g.files) || 0;
  const extracted = Number(g.extracted) || 0;
  const proposals =
    typeof g.rcd_baseline_proposal_rows === "number" ? g.rcd_baseline_proposal_rows : null;
  const parts = [
    tr("Process extracted {n} of {t} files")
      .replace("{n}", String(extracted))
      .replace("{t}", String(files)),
  ];
  if (proposals != null && proposals > 0) {
    parts.push(
      tr("{n} RCD¹ draft proposals from PDF notes / tables").replace("{n}", String(proposals)),
    );
  } else {
    parts.push(tr(RCD_VACUUM_NO_PROPOSALS));
  }
  const q = _quarantineBit(g);
  if (q.text) parts.push(q.text);
  parts.push(tr(RCD_VACUUM_RCD2_LINE));
  return {
    present: true,
    text: `${tr("Vacuum receipt")} — ${parts.join(" · ")}`,
    proposals,
    quarantined: q.quarantined,
  };
}

/**
 * Paint (or repaint) the receipt line on the RCD panel. Idempotent per host.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} glance
 * @param {{ pathwayButton?: Function, document?: Document, state?: object }} [opts]
 */
export function paintRcdVacuumReceipt(host, glance, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let line = host.querySelector("[data-rcd-vacuum-receipt]");
  if (!line) {
    line = doc.createElement("p");
    line.className = "rcd-ground rcd-vacuum-receipt";
    line.setAttribute("data-rcd-vacuum-receipt", "1");
    const anchor = host.querySelector(".rcd-ground");
    if (anchor && anchor.parentNode === host) anchor.insertAdjacentElement("afterend", line);
    else host.appendChild(line);
  }
  const view = vacuumReceiptView(glance, opts.state);
  line.dataset.receipt = view.present ? "present" : "absent";
  if (view.fromState) line.dataset.receiptSource = "state";
  else delete line.dataset.receiptSource;
  line.replaceChildren();
  line.appendChild(doc.createTextNode(view.text));
  line.title = tr(
    "Counts from the as-of state when present — never invented, never a second extract count. RCD² terminations are authored after ONM seed; the vacuum fills RCD¹.",
  );
  if (!view.present && typeof opts.pathwayButton === "function") {
    line.appendChild(doc.createTextNode(" "));
    line.appendChild(
      opts.pathwayButton(tr(RCD_VACUUM_RECEIPT_ABSENT_LABEL), { id: "versions" }, { document: doc, quiet: true }),
    );
  }
  return line;
}

/**
 * Wait line — another bid's extract counts are not this receipt.
 * @param {HTMLElement|null} host
 * @param {{ document?: Document }} [opts]
 */
function paintReceiptReading(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let line = host.querySelector("[data-rcd-vacuum-receipt]");
  if (!line) {
    line = doc.createElement("p");
    line.className = "rcd-ground rcd-vacuum-receipt";
    line.setAttribute("data-rcd-vacuum-receipt", "1");
    const anchor = host.querySelector(".rcd-ground");
    if (anchor && anchor.parentNode === host) anchor.insertAdjacentElement("afterend", line);
    else host.appendChild(line);
  }
  line.dataset.receipt = "reading";
  delete line.dataset.receiptSource;
  line.replaceChildren(doc.createTextNode(tr(RCD_VACUUM_RECEIPT_READING)));
  return line;
}

/**
 * Paint this prefix's ledger. A glance from another bid is not painted first.
 * A failed read of this prefix says the receipt is absent. State wins when it lands.
 * @param {HTMLElement|null} host
 * @param {{ prefix: string, pathwayButton?: Function, gatewayFetch?: Function, document?: Document, fetchRuntimeState?: Function, gatewayJson?: Function }} opts
 */
export async function mountRcdVacuumReceipt(host, opts = {}) {
  if (!host) return null;
  const prefix = String(opts.prefix || "").trim();
  const seq = String((Number(host.dataset.rcdVacuumSeq) || 0) + 1);
  host.dataset.rcdVacuumSeq = seq;
  const live = () => host.isConnected !== false && host.dataset.rcdVacuumSeq === seq;
  if (!prefix) {
    paintRcdVacuumReceipt(host, lastIngestEtl(), opts);
    paintRcdCatch(host, lastRuntimeState(), opts);
    return host.querySelector("[data-rcd-vacuum-receipt]");
  }
  paintReceiptReading(host, opts);
  let glance = null;
  let state = null;
  try {
    const ctx = opts.gatewayFetch
      ? await fetchLoopContext(prefix, opts.gatewayFetch)
      : await fetchLoopContext(prefix);
    if (ctx && typeof ctx === "object") glance = noteIngestEtlFromLoopContext(ctx);
  } catch {
    glance = null;
  }
  try {
    const fetchState = typeof opts.fetchRuntimeState === "function" ? opts.fetchRuntimeState : fetchRuntimeState;
    state = await fetchState(prefix, { gatewayJson: opts.gatewayJson });
  } catch {
    /* as-of line is additive */
  }
  if (live()) {
    paintRcdVacuumReceipt(host, glance, { ...opts, state });
    if (state) paintStateRead(host, state, opts);
    paintRcdCatch(host, state || lastRuntimeState(), opts);
  }
  return host.querySelector("[data-rcd-vacuum-receipt]");
}

export default { vacuumReceiptView, paintRcdVacuumReceipt, mountRcdVacuumReceipt };
