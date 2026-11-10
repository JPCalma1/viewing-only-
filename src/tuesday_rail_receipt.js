/** I-06 — one result sentence on the rail after a Tuesday click. */

import { dockRailReceipt, reopenGuidance } from "./tuesday_rail_volume_place.js";
import { lastRuntimeState } from "./runtime_state_face.js";
import { paintCatchJoinNextTo } from "./tuesday_rail_catch_join.js";

export const OPEN_FFF_SLACK_ATTR = "data-fff-slack";
export const OPEN_FFF_SLACK_UNREAD = "as-of unread";

export const TUESDAY_RAIL_RECEIPT_ID = "luxon-tuesday-rail-receipt";
export const TUESDAY_RAIL_RECEIPT_ROLE = "tuesday-rail-receipt";
export const TUESDAY_RAIL_RECEIPT_HOST_ID = "luxon-tuesday-rail-receipt-host";

function parkReceipt(rail, host) {
  host.style.cssText = "position:static;margin:0;padding:2px 6px;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.3;max-width:100%;text-align:center;pointer-events:none";
  if (host.parentElement !== rail.parentElement) rail.insertAdjacentElement("afterend", host);
}

export function clearTuesdayRailReceipt(doc) {
  try {
    doc?.getElementById?.(TUESDAY_RAIL_RECEIPT_HOST_ID)?.remove();
    doc?.getElementById?.(TUESDAY_RAIL_RECEIPT_ID)?.remove();
  } catch {
    /* optional */
  }
}

function fffSlack(leans) {
  if (!leans || typeof leans !== "object") return "";
  const a = ["form", "formless", "fix", "undecided"].map((k) => Number(leans[k]));
  if (!a.some(Number.isFinite)) return "";
  return `Form ${a[0] || 0} · Formless ${a[1] || 0} · Fix ${a[2] || 0} · undecided ${a[3] || 0}`;
}

/** Paints one sentence under the rail and marks the step cell. Never a percent. */
export function paintTuesdayRailReceipt(doc, opts = {}) {
  if (!doc) return null;
  const rail = doc.getElementById("luxon-tuesday-rail");
  if (!rail || rail.hidden) {
    clearTuesdayRailReceipt(doc);
    return null;
  }
  const dismissed = rail.dataset.guidanceDismissed === "1";
  if (!dismissed) reopenGuidance(doc);
  const sentence = String(opts.sentence || "").trim();
  if (!sentence || /%/.test(sentence)) return null;
  let host = doc.getElementById(TUESDAY_RAIL_RECEIPT_HOST_ID);
  if (!host) {
    host = doc.createElement("div");
    host.id = TUESDAY_RAIL_RECEIPT_HOST_ID;
    doc.body.appendChild(host);
  }
  const volume = dismissed
    ? doc.querySelector("[data-volume-placed='1']")
    : doc.querySelector("[data-volume-placed='1']:not([hidden])");
  if (volume) dockRailReceipt(volume);
  else parkReceipt(rail, host);
  let line = doc.getElementById(TUESDAY_RAIL_RECEIPT_ID);
  if (!line) {
    line = doc.createElement("p");
    line.id = TUESDAY_RAIL_RECEIPT_ID;
    line.setAttribute("data-role", TUESDAY_RAIL_RECEIPT_ROLE);
    line.style.cssText = "margin:0";
    host.appendChild(line);
  } else if (line.parentNode !== host) {
    host.appendChild(line);
  }
  line.hidden = false;
  const state = opts.state !== undefined ? opts.state : lastRuntimeState();
  paintCatchJoinNextTo(host, state, { document: doc });
  const stepId = String(opts.stepId || "").trim();
  if (stepId === "open") {
    const bit = fffSlack(state?.catch?.leans) || OPEN_FFF_SLACK_UNREAD;
    line.setAttribute(OPEN_FFF_SLACK_ATTR, "1");
    line.textContent = `${sentence} · ${bit}`;
  } else {
    line.removeAttribute(OPEN_FFF_SLACK_ATTR);
    line.textContent = sentence;
  }
  const cell = stepId ? rail.querySelector(`[data-tuesday-step="${stepId}"]`) : null;
  if (cell) {
    cell.setAttribute("data-receipt", "1");
    const asOf = String(opts.asOf || "").trim();
    cell.setAttribute("title", asOf || sentence);
  }
  return line;
}
