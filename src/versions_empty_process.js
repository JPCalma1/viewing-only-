// A bid with files but no snapshot must offer one explicit Process click.
//
// Field report 2026-10-12 (a field user, bid mdcc/sample-bid): the only Process button lived on a
// snapshot row, and the automatic start after a Pull is skipped when a retry brings the same
// files. A never-processed bid therefore had no way forward. This paints the same Process
// click the row button uses (runVersionsProcessClick), in the empty state. Opening or
// rendering the screen never starts it — only a click does.

import { notifyComplete as defaultNotifyComplete } from "./bid_upload_api.js";
import { setOrchestratorRunIdForPrefix } from "./gateway_settings.js";
import { tr } from "./i18n.js";
import { runVersionsProcessClick } from "./versions_inflight_ux.js";

/**
 * @param {HTMLElement|null} actionsEl the Versions actions bar
 * @param {object} ctx prefix, bid, selectionEpoch, processWaitApi, processWait, loadVersions,
 *   setStatus, setProcessWaiting, waitingPoll, isUnsafe (+ optional notifyComplete, setRunId)
 * @returns {HTMLButtonElement|null} the button, or null when there is nothing safe to process
 */
export function paintEmptyProcess(actionsEl, ctx) {
  const prefix = String(ctx?.prefix || "").trim();
  if (!actionsEl || !prefix) return null;
  if (ctx.isUnsafe?.(prefix, ctx.bid, "")) return null;
  // A repaint of the same bar must not leave two buttons.
  for (const old of actionsEl.querySelectorAll("[data-versions-process-empty]")) old.remove();
  const host = document.createElement("span");
  host.dataset.versionsProcessEmpty = "1";
  const note = document.createElement("span");
  note.className = "versions-receipt-note";
  note.textContent = tr("Turns the pulled drawings into rows you can check. Timing depends on file size.");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "panel-quick-btn versions-load-btn--primary";
  btn.dataset.versionsProcess = "1";
  btn.textContent = tr("Process this bid");
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    const epochAtClick = ctx.selectionEpoch?.();
    await runVersionsProcessClick({
      prefix,
      stillViewing: () => ctx.selectionEpoch?.() === epochAtClick,
      arm: (armOpts) => ctx.processWaitApi?.arm(prefix, armOpts),
      notifyComplete: ctx.notifyComplete || defaultNotifyComplete,
      setRunId: ctx.setRunId || setOrchestratorRunIdForPrefix,
      loadVersions: ctx.loadVersions,
      setStatus: ctx.setStatus,
      tr,
      processBtn: btn,
      note,
      processWait: ctx.processWait,
      setProcessWaiting: ctx.setProcessWaiting,
      waitingPoll: ctx.waitingPoll,
      queuedStatus: tr("Check queued — starting."),
      runningStatus: tr(
        "Process running — timing depends on file size. Watch the check in Versions, then Open.",
      ),
    });
  });
  host.append(btn, note);
  actionsEl.append(host);
  return btn;
}
