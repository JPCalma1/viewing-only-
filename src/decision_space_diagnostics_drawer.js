import { mountDriverSeat } from "./runtime_driver_ui.js";
import { mountLoopRibbon } from "./runtime_loop_ribbon.js";
import { lastIngestEtl } from "./loop_context_client.js";
import { entryNamesOriginalFile } from "./decision_source_line.js";
import { paintDecisionGrain } from "./decision_space_grain_face.js";
import {
  circuitLine,
  circuitModel,
  lastCircuitSrc,
  noteCircuitSrc,
  paintCircuitBind,
} from "./circuit_bind_reading.js";
import { dsClassView, paintDecisionClass } from "./decision_space_class_face.js";
import { tr } from "./i18n.js";

export function mountDiagnosticsDrawer({ doc, gatewayFetch, getPrefix, getFffLine }) {
  const ownerDoc = doc || document;
  const el = ownerDoc.createElement("details");
  el.className = "ds-diagnostics-line";
  el.setAttribute("data-ds-runtime-diagnostics", "");

  const summary = ownerDoc.createElement("summary");
  summary.textContent = tr("Background Runtime Loop & Provenance Diagnostics (Auto-seeded · click to inspect)");
  const explanation = ownerDoc.createElement("div");
  explanation.textContent =
    tr("The background runtime loop extracts files and proposes draft") +
    " FFF " +
    tr("rows automatically; only your Validate or Reject changes a decision row.");
  const ribbonHost = ownerDoc.createElement("div");
  ribbonHost.className = "ds-loop-ribbon";
  const driverHost = ownerDoc.createElement("div");
  driverHost.className = "ds-driver-seat";
  const feedbackLine = ownerDoc.createElement("div");
  feedbackLine.className = "step-dec-summary ds-feedback";
  const stripsHost = ownerDoc.createElement("div");
  stripsHost.className = "ds-diagnostic-strips";
  el.append(summary, explanation, ribbonHost, driverHost, feedbackLine, stripsHost);

  let ribbon = null;
  async function loadCatalog() {
    try {
      const r = await gatewayFetch("/v1/runtime/tools");
      if (!r || !r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  async function runTool(tool, args) {
    try {
      const r = await gatewayFetch("/v1/runtime/tools/call", {
        method: "POST",
        body: JSON.stringify({ tool, args: args || {} }),
      });
      if (!r || !r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  async function advanceLoop(payload) {
    try {
      const r = await gatewayFetch("/v1/runtime/loop/advance", {
        method: "POST",
        body: JSON.stringify(payload || {}),
      });
      if (!r || !r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  let driverDispose = null;
  let driverPrefix = null;
  function ensureDriver(prefix) {
    try {
      if (!prefix) {
        if (driverDispose) driverDispose();
        driverDispose = null;
        driverPrefix = null;
        driverHost.style.display = "none";
        return;
      }
      if (prefix === driverPrefix && driverDispose) return;
      if (driverDispose) driverDispose();
      driverPrefix = prefix;
      driverDispose = mountDriverSeat(driverHost, {
        prefix,
        gatewayFetch,
        loadState: async (completed) => {
          ribbon?.signal("working", "next_step", "OpenClaw is re-ranking the next step…", "decision_space");
          try {
            const r = await gatewayFetch("/v1/runtime/next-step", {
              method: "POST",
              body: JSON.stringify({ key_prefix: prefix, completed_step_ids: completed }),
            });
            if (!r || !r.ok) {
              ribbon?.signal("idle");
              return null;
            }
            const state = await r.json();
            const next = state && state.next_step;
            ribbon?.signal("done", "", next && next.title ? `Next: ${next.title}` : "Loop clean — nothing to act on.");
            return state;
          } catch {
            ribbon?.signal("idle");
            return null;
          }
        },
      });
    } catch {
      /* the driver seat is advisory; never break the panel */
    }
  }

  function ensure(prefix) {
    if (!ribbon) {
      try {
        ribbon = mountLoopRibbon(ribbonHost, {
          loadCatalog,
          runTool,
          advanceLoop,
          getActivePrefix: () => (typeof getPrefix === "function" ? getPrefix() : ""),
          getFffLine,
        });
      } catch {
        ribbon = null;
      }
    }
    ensureDriver(prefix);
  }

  function signal(...args) {
    ribbon?.signal(...args);
  }

  function renderFeedback(fb) {
    feedbackLine.replaceChildren();
    if (!fb || !fb.events) {
      feedbackLine.textContent = "";
      return;
    }
    const accepted = fb.accepted || 0;
    const rejected = fb.rejected || 0;
    const decided = accepted + rejected;
    feedbackLine.textContent =
      `Feedback: ${fb.proposed || 0} proposed · ${accepted} of ${decided} accepted · ${rejected} of ${decided} rejected`;
  }

  function paintStrips(entries, ctx = {}) {
    const list = Array.isArray(entries) ? entries : [];
    const prior = lastCircuitSrc() || {};
    const named = list.filter(entryNamesOriginalFile).length;
    const circuitSrc = {
      referenced: ctx.referenced || prior.referenced,
      pullFiles: lastIngestEtl()?.files,
      dsSource: list.length
        ? { present: true, count: list.length, named_count: named }
        : prior.dsSource || null,
      prefix: ctx.prefix || "",
    };
    noteCircuitSrc(circuitSrc);
    paintDecisionGrain(stripsHost, list, { document: ownerDoc });
    paintCircuitBind(stripsHost, circuitLine(circuitModel(circuitSrc)), { document: ownerDoc });
    paintDecisionClass(
      stripsHost,
      dsClassView({
        droppedForeign: ctx.droppedForeign,
        unreceipted: ctx.unreceipted,
        leftoverSchema: ctx.leftoverSchema,
        bound: Boolean(circuitSrc.referenced?.door && String(circuitSrc.referenced.door).toLowerCase() !== "unknown"),
        dsCount: list.length,
      }),
      { document: ownerDoc },
    );
  }

  function clear() {
    stripsHost.replaceChildren();
    feedbackLine.replaceChildren();
  }

  return { el, ensure, signal, renderFeedback, paintStrips, clear };
}
