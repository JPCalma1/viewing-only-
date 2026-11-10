/**
 * Process next after a SharePoint server Pull.
 *
 * A dry-run id alone is not a held ticket. Watch it in Versions.
 * Live publish still arms Versions. The Add Files door is a real button.
 */

import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { pathwayButton } from "./pathway_button.js";
import { pullProcessNext } from "./sharepoint_after_pull_receipt.js";
import {
  REVIEW_APPROVE_PLATFORM_LABEL,
  WAIT_TICKET_VERSIONS_LABEL,
} from "./process_vocabulary.js";
import {
  processWaiting,
  processWaitingPrefix,
  processWaitingRunId,
  setProcessWaiting,
} from "./state/stores.js";
import "./session_work_logout.js";
import "./process_wait_persist.js";

export const PULL_PROCESS_DOOR_ROLE = "sharepoint-pull-process-door";

/**
 * @param {{ keyPrefix?: string, runId?: string, expectRunId?: string, source?: string } | null} wait
 * @returns {{ source: string, keyPrefix: string, runId: string, expectRunId: string } | null}
 */
export function armPullProcessWait(wait) {
  const keyPrefix = String(wait?.keyPrefix || "").trim();
  if (!keyPrefix) return null;
  const runId = String(wait.runId || wait.expectRunId || "").trim();
  setProcessWaiting(true, { prefix: keyPrefix, runId });
  const payload = {
    source: String(wait.source || "sharepoint_pull"),
    keyPrefix,
    runId,
    expectRunId: String(wait.expectRunId || runId).trim(),
  };
  try {
    eventBus.publish(TOPICS.VERSIONS_START_WAITING_POLL, payload);
  } catch {
    /* Versions may not be mounted — atom still holds the wait */
  }
  return payload;
}

/** @returns {{ keyPrefix: string, runId: string, expectRunId: string } | null} */
export function pendingProcessWait() {
  if (!processWaiting.get()) return null;
  const keyPrefix = String(processWaitingPrefix.get() || "").trim();
  if (!keyPrefix) return null;
  const runId = String(processWaitingRunId.get() || "").trim();
  return { keyPrefix, runId, expectRunId: runId };
}

/**
 * First Versions mount — arm the poll the Pull already started.
 * @param {(prefix: string, opts?: { runId?: string, expectRunId?: string }) => unknown} arm
 */
export function replayPendingProcessWait(arm) {
  const pending = pendingProcessWait();
  if (!pending || typeof arm !== "function") return pending;
  try {
    void arm(pending.keyPrefix, { runId: pending.runId, expectRunId: pending.expectRunId });
  } catch {
    /* replay is best-effort — atom stays until the next open */
  }
  return pending;
}

/**
 * @param {HTMLElement | null} statusEl
 * @param {{ document?: Document, kind?: "approve" | "ticket" }} [opts]
 */
export function paintPullProcessDoor(statusEl, opts = {}) {
  if (!statusEl || !statusEl.parentElement) return null;
  const host = statusEl.parentElement;
  const doc = opts.document || statusEl.ownerDocument || document;
  for (const old of host.querySelectorAll(`[data-role="${PULL_PROCESS_DOOR_ROLE}"]`)) {
    old.remove();
  }
  const approve = opts.kind === "approve";
  const box = doc.createElement("div");
  box.dataset.role = PULL_PROCESS_DOOR_ROLE;
  box.dataset.kind = opts.kind || "ticket";
  box.appendChild(
    pathwayButton(
      approve ? REVIEW_APPROVE_PLATFORM_LABEL : WAIT_TICKET_VERSIONS_LABEL,
      { id: approve ? "manufacturing" : "versions" },
      { document: doc, next: true },
    ),
  );
  statusEl.insertAdjacentElement("afterend", box);
  return box;
}

/**
 * Dry ticket → Approve door, no openable wait. Live publish still arms Versions.
 * @param {HTMLElement | null} statusEl
 * @param {{ trigger?: string, prefix?: string, run_id?: string, ticket_id?: string } | null} afterPull
 * @param {{ document?: Document }} [opts]
 */
export function applyPullProcessNext(statusEl, afterPull, opts = {}) {
  const next = pullProcessNext(afterPull);
  if (!next) {
    clearPullProcessDoor(statusEl);
    return null;
  }
  if (next.armWait && next.runId) {
    armPullProcessWait({
      keyPrefix: next.keyPrefix,
      runId: next.runId,
      expectRunId: next.runId,
    });
  }
  return paintPullProcessDoor(statusEl, { kind: next.kind, document: opts.document });
}

/** @param {HTMLElement | null} statusEl */
export function clearPullProcessDoor(statusEl) {
  const host = statusEl?.parentElement;
  if (!host) return;
  for (const old of host.querySelectorAll(`[data-role="${PULL_PROCESS_DOOR_ROLE}"]`)) {
    old.remove();
  }
}
