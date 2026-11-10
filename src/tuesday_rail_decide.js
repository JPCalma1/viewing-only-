/** One-click Decide from the Tuesday rail — land on a row with From: + basis. */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { focusDecisionEntry } from "./decision_space_focus.js";
import { paintTuesdayRailReceipt } from "./tuesday_rail_receipt.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import {
  fffProgressLine,
  readFffProgress,
  loadFffProgress,
} from "./fff_decision_progress.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { liveOpenBid } from "./live_open_bid.js";

// Field report 2026-10-13: "Process, then Open, makes the rows" was false for a review. Rows now
// come from the review: the platform makes them within 30 minutes, or Interpret makes them now.
export const DECIDE_NO_ROW =
  "No row to Accept or Reject yet. After Process, press Interpret in Decision Space to make this review's rows now; the platform also makes them within 30 minutes.";
export const DECIDE_NO_ROW_PATH = "Process, then Open →";
export const DECIDE_NO_ROW_DOES = "No row to Accept or Reject.";
export const DECIDE_NO_ROW_NEXT = "Next: Process, then Open.";
export const DECIDE_NO_ROW_BASIS = "Basis: a Decision Space row with From:.";
export const DECIDE_ROW_FALLBACK = "From: this row — accept or reject (Decide).";
export const DECIDE_FFF_PATH = "Validate in Decision Space →";
const INTERPRET_FORWARD = "Interpret rows →";
const OUTPUTS_FORWARD = "Open Outputs →";
const COMMAND_FORWARD = "Open Platform Command →";

function enabledInterpret(root) {
  const nodes = root?.querySelectorAll?.("[data-ds-interpret]") || [];
  for (const node of nodes) {
    if (node.disabled || node.getAttribute?.("aria-disabled") === "true") continue;
    return node;
  }
  return null;
}

function forwardWhenOpen(doc, interpret) {
  if (interpret) {
    return {
      label: INTERPRET_FORWARD,
      payload: { id: "decision_space" },
      onClick: () => interpret.click(),
    };
  }
  if (!doc.getElementById?.("outputs_panel") && doc.getElementById?.("manufacturing_panel")) {
    return { label: COMMAND_FORWARD, payload: { id: "platform_command" } };
  }
  return { label: OUTPUTS_FORWARD, payload: { id: "outputs" } };
}

const _PENDING = new Set(["proposed", "open"]);

/** The first row that still needs Accept or Reject. A pill-less row is that row. */
export function firstDecisionEntryId(panel) {
  const rows = panel?.querySelectorAll?.("[data-decision-entry]");
  if (!rows?.length) return "";
  let fallback = "";
  let sawPill = false;
  for (const wrap of rows) {
    const id = String(wrap.getAttribute?.("data-decision-entry") || "").trim();
    if (!id) continue;
    // Rows paint .luxon-pill[data-step-dec] (step_dec_luxon_pill.js); older
    // derives may still emit .step-dec-pill markup — match both.
    const pill = wrap.querySelector?.(".step-dec-pill, [data-step-dec]");
    if (!pill) {
      if (!fallback) fallback = id;
      continue;
    }
    sawPill = true;
    const text = String(pill.textContent || "").trim().toLowerCase();
    if (_PENDING.has(text)) return id;
  }
  return sawPill ? "" : fallback;
}

function rowFromLine(wrap) {
  const from = String(
    wrap?.querySelector?.("[data-ds-source], .ds-source-line")?.textContent || "",
  ).trim();
  const basis = String(wrap?.querySelector?.("[data-ds-basis]")?.textContent || "").trim();
  return [from, basis].filter(Boolean).join(" · ");
}

export function buildProcessOpenReceipt(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const manifest = opts.manifest || null;
  const domReceipt = String(doc?.getElementById?.("versions_panel")?.dataset?.versionsRunReceipt || "").trim();
  const [domRunId = "", domStatus = ""] = domReceipt.split("·").map((s) => s.trim());
  const runId = String(
    opts.runId ||
      manifest?.computeRunId ||
      manifest?.canonicalIds?.computeRunId ||
      manifest?.viewer?.computeRunId ||
      domRunId ||
      "",
  ).trim();
  const s = manifest?.validation?.summary || manifest?.viewer || {};
  const yieldBits = [];
  const d = Number(s.documentControlRows);
  if (Number.isFinite(d) && d > 0) yieldBits.push(`${d} drawings`);
  const b = Number(s.boqLines);
  if (Number.isFinite(b) && b > 0) yieldBits.push(`${b} BOQ rows`);
  const p = Number(s.pdfPageRows);
  if (Number.isFinite(p) && p > 0) yieldBits.push(`${p} pages`);
  const sch = Number(s.scheduleRows);
  if (Number.isFinite(sch) && sch > 0) yieldBits.push(`${sch} schedule rows`);
  const yieldSummary =
    String(opts.yieldSummary || "").trim() || (yieldBits.length ? yieldBits.join(" · ") : "yield not read");
  const hasGeo =
    typeof opts.hasGeometry === "boolean"
      ? opts.hasGeometry
      : Boolean(
          (Array.isArray(manifest?.viewer?.primaryXktUrls) && manifest.viewer.primaryXktUrls.length > 0) ||
            (Array.isArray(manifest?.viewer?.primaryGltfUrls) && manifest.viewer.primaryGltfUrls.length > 0),
        );
  const status =
    String(opts.status || domStatus || "").trim() || (runId ? (hasGeo ? "Loaded" : "Opened — no 3D") : "Open");
  const openable = Boolean(runId);
  const line = runId
    ? `${tr("Run receipt:")} ${runId} · ${yieldSummary} · ${tr(status)}`
    : tr("Run receipt: open Versions to inspect or start Process.");
  return { runId, yieldSummary, status, openable, line };
}

function paintFffDecide(doc, panel, progress) {
  const result = panel?.querySelector?.("[data-role='tuesday-arrive-decide-result']");
  const line = fffProgressLine(progress);
  if (result) {
    result.hidden = false;
    result.textContent = line;
    result.setAttribute("data-decide-fff", "1");
    result.removeAttribute("data-decide-explain");
    result.removeAttribute("title");
  }
  paintTuesdayRailReceipt(doc, { stepId: "decide", sentence: line });
  const host = panel?.querySelector?.("[data-role='tuesday-arrive-decide']") || panel;
  if (host) {
    for (const button of host.querySelectorAll("[data-pathway]")) {
      if (!button.hasAttribute("data-decide-fff")) button.remove();
    }
    if (!host.querySelector("[data-pathway][data-decide-fff]")) {
      const button = pathwayButton(
        tr(DECIDE_FFF_PATH),
        { id: "decision_space" },
        {
          document: doc,
          onClick: () => {
            const id = firstDecisionEntryId(panel);
            if (id) focusDecisionEntry(panel, id);
          },
        },
      );
      button.dataset.decideFff = "1";
      host.appendChild(button);
    }
  }
  for (const interpret of panel?.querySelectorAll?.("[data-ds-interpret]") || []) {
    interpret.removeAttribute("data-luxon-highlight");
  }
}

/** Clicks-to-start 1. Expands the first row so From: + Validate sit before the prompt. */
export function handleTuesdayDecideClick(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return { clicks: 1, hasRow: false };
  const panel = opts.panel || doc.getElementById("decision_space_panel");
  const id = firstDecisionEntryId(panel);
  const result = panel?.querySelector?.("[data-role='tuesday-arrive-decide-result']");
  if (id && panel) {
    focusDecisionEntry(panel, id);
    const wrap = panel.querySelector(`[data-decision-entry="${id}"]`);
    const sentence = rowFromLine(wrap) || tr(DECIDE_ROW_FALLBACK);
    if (result) {
      result.hidden = false;
      result.textContent = sentence;
    }
    paintTuesdayRailReceipt(doc, { stepId: "decide", sentence });
    return { clicks: 1, hasRow: true, from: sentence };
  }
  const prefix = resolveActiveBidPrefix(opts.getPrefix);
  const cached =
    "fffProgress" in opts ? opts.fffProgress : readFffProgress(prefix);
  if (cached?.rows > 0) {
    paintFffDecide(doc, panel, cached);
    return { clicks: 1, hasRow: false, fff: cached };
  }
  if (result) {
    result.hidden = false;
    result.textContent = tr(DECIDE_NO_ROW);
    result.setAttribute("data-decide-explain", "1");
    result.setAttribute(
      "title",
      `${tr(DECIDE_NO_ROW_DOES)} ${tr(DECIDE_NO_ROW_NEXT)} ${tr(DECIDE_NO_ROW_BASIS)}`,
    );
  }
  paintTuesdayRailReceipt(doc, { stepId: "decide", sentence: tr(DECIDE_NO_ROW) });
  const receipt = buildProcessOpenReceipt(opts);
  const opened = snapshotAlreadyOpen();
  const interpret = enabledInterpret(panel);
  if ((opened || receipt.openable) && interpret) {
    interpret.setAttribute("data-luxon-highlight", "1");
    interpret.focus?.({ preventScroll: true });
  }
  const forward = opened ? forwardWhenOpen(doc, interpret) : null;
  const host = panel?.querySelector?.("[data-role='tuesday-arrive-decide']") || panel;
  if (host) {
    let receiptEl = host.querySelector("[data-role='tuesday-process-open-receipt']");
    if (!receiptEl) {
      receiptEl = doc.createElement("p");
      receiptEl.setAttribute("data-role", "tuesday-process-open-receipt");
      host.appendChild(receiptEl);
    }
    receiptEl.setAttribute("data-run-id", receipt.runId);
    receiptEl.setAttribute("data-run-status", receipt.status);
    receiptEl.textContent = receipt.line;
    let btn = host.querySelector("[data-pathway]");
    const wanted = forward ? forward.payload.id : "versions";
    if (btn && btn.getAttribute("data-pathway") !== wanted) {
      btn.remove();
      btn = null;
    }
    if (!btn) {
      btn = forward
        ? pathwayButton(forward.label, forward.payload, { document: doc, onClick: forward.onClick })
        : pathwayButton(tr(DECIDE_NO_ROW_PATH), { id: "versions" }, { document: doc });
      host.appendChild(btn);
    }
    if (!btn.dataset.receiptWired) {
      btn.dataset.receiptWired = "1";
      btn.addEventListener("click", () => {
        const latest = buildProcessOpenReceipt(opts);
        receiptEl.setAttribute("data-receipt-clicked", "1");
        receiptEl.setAttribute("data-run-id", latest.runId);
        receiptEl.setAttribute("data-run-status", latest.status);
        receiptEl.textContent = latest.line;
      });
    }
  }
  const outcome = { clicks: 1, hasRow: false, receipt };
  if (prefix && !("fffProgress" in opts)) {
    outcome.fffRead = loadFffProgress(prefix, {
      fetcher: opts.fetcher,
      getOpenBid: opts.getOpenBid || liveOpenBid,
    }).then((progress) => {
      if (progress?.rows > 0 && result?.getAttribute("data-decide-explain") === "1") {
        paintFffDecide(doc, panel, progress);
      }
      return progress;
    });
  }
  return outcome;
}
