/**
 * Phase 28 R4 — settle a stalled or blocked bid on Platform Command.
 *
 * Each stalled/blocked wait offers exactly one of: *Re-run* (a proposal — a person says yes by
 * pressing Process in Versions; this never starts a run), *Mark trial*, or *Close with a reason*.
 * The record lands through PUT /v1/runtime/journey/settle and comes back on the journey read as
 * `settled`, which then shows instead of the buttons. Only an operator sees the actions.
 */

import { fetchWithDeadline } from "./fetch_deadline.js";
import { resolveGatewayAuth } from "./gateway_settings.js";
import { tr } from "./i18n.js";
import { keyForRetryableWrite, settleRetryableWrite, withIdempotencyKey } from "./idempotency_header.js";

const ACTIONS = ["rerun", "trial", "close"];

/** PUT /v1/runtime/journey/settle for one bid. Retryable: same key for the same body. */
export async function postSettle(journey, action, reason) {
  const prefix = String(journey?.prefix || "").trim();
  const auth = await resolveGatewayAuth();
  if (!auth?.configured || !auth.authorization) return { status: 0 };
  const body = JSON.stringify({ prefix, action, reason: String(reason || "") });
  const key = keyForRetryableWrite(`journey:settle:${prefix}:${body}`);
  const r = await fetchWithDeadline(`${String(auth.gatewayUrl || "").replace(/\/+$/, "")}/v1/runtime/journey/settle`, {
    method: "PUT",
    mode: "cors",
    headers: withIdempotencyKey({ Authorization: auth.authorization, "Content-Type": "application/json" }, key),
    body,
  });
  settleRetryableWrite(`journey:settle:${prefix}:${body}`, r.status);
  return { status: r.status, body: await r.json().catch(() => null) };
}

function settledLine(action, reason) {
  if (action === "trial") return tr("Marked trial");
  if (action === "rerun") return tr("Re-run proposed — press Process in Versions to say yes");
  if (action === "close") return tr("Closed: {reason}").replace("{reason}", String(reason || ""));
  return "";
}

/**
 * The settle row under a stalled/blocked wait on Platform Command: the recorded action or reason
 * once settled, else the three actions. Null for other stages or a caller with no operator role.
 */
export function settleRow(doc, journey, opts = {}) {
  const stage = String(journey?.stage || "");
  if (stage !== "stalled" && stage !== "blocked") return null;
  const row = doc.createElement("div");
  row.style.cssText = "margin:2px 0 6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:var(--lux-fs-sm, 0.875rem)";
  const settled = journey.settled && typeof journey.settled === "object" ? journey.settled : null;
  if (settled && settledLine(settled.action, settled.reason)) {
    row.dataset.journeySettled = String(settled.action);
    const p = doc.createElement("span");
    p.textContent = settledLine(settled.action, settled.reason);
    row.appendChild(p);
    return row;
  }
  if (!opts.canSettle) return null;
  const settle = opts.settle || postSettle;
  const status = doc.createElement("span");
  status.dataset.journeySettleStatus = "";
  const say = (text) => { status.textContent = text; };
  const act = (action, reason) => {
    say(tr("Recording…"));
    void settle(journey, action, reason || "").then((r) => {
      if (Number(r?.status) === 200) {
        opts.onDone?.();
      } else {
        say(tr("The settle could not be recorded ({status}).").replace("{status}", String(r?.status || "?")) + " " + tr("Choose it again to retry."));
      }
    }).catch(() => say(tr("The settle could not be recorded.") + " " + tr("Choose it again to retry.")));
  };
  for (const action of ACTIONS) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "panel-quick-btn";
    btn.dataset.journeySettle = action;
    btn.textContent = action === "rerun" ? tr("Propose re-run")
      : action === "trial" ? tr("Mark trial") : tr("Close with a reason");
    btn.addEventListener("click", () => {
      if (action !== "close") return act(action, "");
      if (row.querySelector("[data-journey-settle-reason]")) return;
      const input = doc.createElement("input");
      input.type = "text";
      input.dataset.journeySettleReason = "";
      input.placeholder = tr("Reason for closing this bid");
      input.style.cssText = "min-width:14rem";
      const confirm = doc.createElement("button");
      confirm.type = "button";
      confirm.className = "panel-quick-btn";
      confirm.dataset.journeySettleConfirm = "";
      confirm.textContent = tr("Record close");
      confirm.addEventListener("click", () => {
        const reason = String(input.value || "").trim();
        if (!reason) return say(tr("A close names its reason."));
        act("close", reason);
      });
      row.insertBefore(input, status);
      row.insertBefore(confirm, status);
      input.focus();
    });
    row.appendChild(btn);
  }
  row.appendChild(status);
  return row;
}

export default { postSettle, settleRow };
