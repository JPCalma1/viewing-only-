// "Next" boxes inside Versions point at the real control, or say why there is none.
//
// Field report 2026-10-12: the Process box's button opened Versions — the panel it is
// painted in — and wrote "You are being sent to…". Nothing moved, so the person was stuck
// on the one step that gates everything after it. A click must change something she can
// see: highlight and focus the control, or state what is missing and what to do first.

import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { tr } from "./i18n.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";

const POINT = {
  pull: {
    selectors: ['[data-workspace-picker="pull"]', '[data-pull-choose="1"]'],
    ready: "The Pull button is highlighted. Press it to get the drawings from the project folder.",
    blocked: "The Pull button is showing but cannot be pressed yet",
    missing:
      "There is no Pull button for this bid yet. Bind the SharePoint folder first.",
  },
  process: {
    selector: "button[data-versions-process]",
    ready: "The Process button is highlighted below. Press it to turn the pulled drawings into rows.",
    blocked: "The Process button is showing but cannot be pressed yet",
    missing:
      "There is no Process button for this bid yet. Pull the drawings first, then pick the bid in the list below.",
  },
  open: {
    selector: "button[data-versions-open-bid]",
    ready: "The Open button is highlighted below. Press it to look at the assembly.",
    blocked: "The Open button is showing but cannot be pressed yet",
    missing:
      "There is no Open button for this bid yet. Process the drawings first, then pick the bid in the list below.",
  },
  return: {
    selector: "button[data-sharepoint-return]",
    ready: "The Return to SharePoint button is highlighted below. Press it to send the approved pack back.",
    blocked: "The Return to SharePoint button is showing but cannot be pressed yet",
    missing:
      "There is no Return to SharePoint button for this bid yet. Approve the pack first, then come back to Return.",
  },
};

const PROCESSED_READY =
  "This bid is already processed, so there is nothing to Process. The Open button is highlighted below. Press it to check the rows.";
const ALREADY_PROCESSED_OPEN =
  "This bid is already processed and open. Next: Accept or reject rows in Decide.";
const ALREADY_OPEN_VERSION =
  "This version is already open. Next: Accept or reject rows in Decide.";

function shown(el) {
  let node = el;
  while (node) {
    if (node.hidden || node.getAttribute?.("aria-hidden") === "true") return false;
    node = node.parentElement;
  }
  return true;
}

function findControl(panel, say) {
  const doc = panel.ownerDocument;
  if (Array.isArray(say.selectors) && doc) {
    for (const sel of say.selectors) {
      for (const el of doc.querySelectorAll(sel)) {
        if (shown(el)) return el;
      }
    }
    return null;
  }
  return panel.querySelector(say.selector);
}

function pointNode(node) {
  if (!node) return;
  const doc = node.ownerDocument;
  if (doc) {
    for (const n of doc.querySelectorAll("[data-luxon-highlight]")) n.removeAttribute("data-luxon-highlight");
  }
  node.setAttribute("data-luxon-highlight", "1");
  scrollIntoViewRespectingMotion(node, { block: "center" });
  node.focus?.({ preventScroll: true });
}

function decideOr(panel, fallback) {
  const doc = panel?.ownerDocument;
  return doc?.querySelector?.('[data-tuesday-step="decide"]') || fallback || null;
}

function currentOpenButton(panel) {
  return [...panel.querySelectorAll('button[data-versions-open-bid][data-versions-current-open="1"]')].find((el) =>
    shown(el),
  );
}

function rowNote(control) {
  const scope = control.closest("tr, li, .versions-actions") || control.parentElement;
  const note = scope?.querySelector?.(".versions-receipt-note") || scope?.parentElement?.querySelector?.(".versions-receipt-note");
  return String(note?.textContent || "").trim();
}

/**
 * @param {"pull"|"process"|"open"|"return"} kind
 * @param {{ panel: HTMLElement, result: HTMLElement, step?: { fix?: string, state?: string, as_of?: string }, quiet?: boolean }} ctx
 * `quiet` keeps a not-found look from writing, so a panel still mounting is not announced as empty.
 * @returns {"ready"|"blocked"|"missing"} what the person was told
 */
export function pointAtNextControl(kind, { panel, result, step, quiet = false }) {
  const say = POINT[kind];
  if (!say || !panel || !result) return "missing";
  const control = findControl(panel, say);
  if (!control && kind === "process") {
    const current = currentOpenButton(panel);
    if (current || snapshotAlreadyOpen()) {
      result.hidden = false;
      pointNode(decideOr(panel, current));
      result.textContent = tr(ALREADY_PROCESSED_OPEN);
      return "ready";
    }
  }
  if (!control && quiet) return "missing";
  result.hidden = false;
  if (!control && kind === "process") {
    // Field report 2026-10-13 (bid mdcc/sample-bid-2): an already processed bid lists only
    // Open buttons, so "Pull the drawings first" was wrong. Its rows exist; point at Open.
    const open = [...panel.querySelectorAll("button[data-versions-open-bid]")].find(
      (el) => shown(el) && !el.disabled && el.getAttribute("data-versions-current-open") !== "1",
    );
    if (open) {
      for (const n of panel.querySelectorAll("[data-luxon-highlight]")) n.removeAttribute("data-luxon-highlight");
      open.setAttribute("data-luxon-highlight", "1");
      scrollIntoViewRespectingMotion(open, { block: "center" });
      open.focus?.({ preventScroll: true });
      result.hidden = false;
      result.textContent = tr(PROCESSED_READY);
      return "ready";
    }
  }
  if (!control) {
    // The rail reading already says what is wrong and how to fix it; show it, never invent one.
    const fix = String(step?.fix || "").trim();
    result.textContent = fix ? `${tr(say.missing)} ${tr("Why")}: ${fix}` : tr(say.missing);
    return "missing";
  }
  if (kind === "open" && control.getAttribute("data-versions-current-open") === "1") {
    pointNode(decideOr(panel, control));
    result.hidden = false;
    result.textContent = tr(ALREADY_OPEN_VERSION);
    return "ready";
  }
  if (control.disabled) {
    const titled = kind === "return" ? String(control.getAttribute("title") || "").trim() : "";
    const why = rowNote(control) || titled || String(control.textContent || "").trim();
    result.textContent = `${tr(say.blocked)}: ${why}`;
    return "blocked";
  }
  for (const n of panel.querySelectorAll("[data-luxon-highlight]")) n.removeAttribute("data-luxon-highlight");
  control.setAttribute("data-luxon-highlight", "1");
  scrollIntoViewRespectingMotion(control, { block: "center" });
  control.focus?.({ preventScroll: true });
  if (kind === "pull" && step?.state === "ready") {
    const when = String(step.as_of || "").slice(0, 16).replace("T", " ");
    result.textContent = `${tr("The drawings were already pulled")}${when ? ` (${when} UTC)` : ""}. ${tr("Press Pull again only if the project folder has new or changed files.")}`;
    return "ready";
  }
  result.textContent = tr(say.ready);
  return "ready";
}
