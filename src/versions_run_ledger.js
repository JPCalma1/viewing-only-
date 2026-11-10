/**
 * Versions run ledger — state.runs from GET /v1/runtime/state.
 *
 * W2: Versions does not invent a second run list. The pointer on
 * `_dryrun/latest.json` is the as-of run (id · status · trigger · sha).
 * Only held-ticket decisions belong on Platform Command. Never invent yield.
 * K5: an open ticket shows its Live → New diff card here too (same gateway calls).
 * K6: decisions stay on Platform Command; Versions only shows the read-only diff.
 */

import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";
import { pathwayButton } from "./pathway_button.js";
import { fetchRuntimeState, lastRuntimeState } from "./runtime_state_face.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { paintCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { paintTicketDiffCards } from "./ticket_diff_card.js";

export const RUNS_ATTR = "data-runtime-runs";
export const VERSIONS_CATCH_JOIN_ID = "luxon-versions-catch-join";

function paintVersionsCatch(host, state, opts = {}) {
  return paintCatchJoinOn(host, state, {
    id: VERSIONS_CATCH_JOIN_ID,
    role: "versions-catch-join",
    document: opts.document,
  });
}

export function runsLine(runs) {
  const r = runs && typeof runs === "object" ? runs : null;
  if (!r || !r.present) {
    return String(r?.note || "").trim() || "No check recorded yet";
  }
  const bits = [];
  const status = String(r.status || "").trim();
  const runId = String(r.run_id || "").trim();
  const trigger = String(r.trigger || "").trim();
  const sha = String(r.sha || "").trim();
  if (status) bits.push(status);
  if (runId) bits.push(runId);
  if (trigger) bits.push(trigger);
  if (sha) bits.push(`sha ${sha.slice(0, 12)}`);
  return bits.join(" · ") || "No check recorded yet";
}

export function paintRunLedger(host, runs, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${RUNS_ATTR}]`);
  const line = runsLine(runs);
  if (!el) {
    el = doc.createElement("div");
    el.setAttribute(RUNS_ATTR, "1");
    el.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;margin:4px 0 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center";
    host.appendChild(el);
  }
  const present = Boolean(runs && runs.present);
  el.dataset.runtimeRunsPresent = present ? "yes" : "no";
  el.replaceChildren();
  const text = doc.createElement("span");
  text.textContent = `${tr("Check:")} ${line}`;
  text.title = tr("The latest check for this bid. Refresh or Open in Versions; only held tickets need a decision on Platform Command.");
  el.appendChild(text);
  if (present) {
    const state = ({ done: "finished", completed: "finished", partial: "failed", interrupted: "failed" })[runs.status] || runs.status;
    const next = processNextPointer("versions", state);
    el.appendChild(pathwayButton(tr(next.button), { id: next.panelId }, { document: doc }));
  }
  return el;
}

export async function mountRunLedger(host, opts = {}) {
  if (!host) return null;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) {
    paintRunLedger(host, { present: false, note: "No check recorded yet" }, opts);
    paintVersionsCatch(host, lastRuntimeState(), opts);
    return host.querySelector(`[${RUNS_ATTR}]`);
  }
  const fetchState = typeof opts.fetchState === "function" ? opts.fetchState : fetchRuntimeState;
  try {
    const state = await fetchState(prefix, { gatewayJson: opts.gatewayJson });
    paintRunLedger(host, state && state.runs, opts);
    paintVersionsCatch(host, state || lastRuntimeState(), opts);
    const ticketCards = paintTicketDiffCards(host, state, { prefix, canApprove: false, document: opts.document });
    if (ticketCards) {
      ticketCards.appendChild(
        pathwayButton(
          tr("Decide on Platform Command →"),
          { id: "manufacturing" },
          { document: opts.document || host.ownerDocument },
        ),
      );
    }
    return host.querySelector(`[${RUNS_ATTR}]`);
  } catch {
    paintTicketDiffCards(host, null);
    paintRunLedger(host, { present: false, note: "not read" }, opts);
    paintVersionsCatch(host, lastRuntimeState(), opts);
    return host.querySelector(`[${RUNS_ATTR}]`);
  }
}

export function attachRunLedger(host, opts = {}) {
  if (!host) return { refresh() {}, dispose() {} };
  const prefix = () => {
    try {
      return String(opts.getPrefix?.() || "").trim();
    } catch {
      return "";
    }
  };
  const refresh = () =>
    mountRunLedger(host, {
      prefix: prefix(),
      fetchState: opts.fetchState,
      gatewayJson: opts.gatewayJson,
      document: opts.document,
    });
  const off = subscribeBidContext({
    isVisible: typeof opts.isVisible === "function" ? opts.isVisible : () => true,
    refresh: () => void refresh(),
    also: ["ingest:row_added"],
  });
  void refresh();
  return {
    refresh: () => void refresh(),
    dispose() {
      try {
        off?.();
      } catch {
        /* best-effort */
      }
    },
  };
}
