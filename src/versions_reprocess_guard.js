import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";

export const WATCH_PROCESS_LABEL = processNextPointer("versions", "running").button;

const inFlight = new Set();

function prefixKey(prefix) {
  return String(prefix || "").trim().replace(/\/+$/, "");
}

function fill(text, map) {
  let out = text;
  for (const [key, val] of Object.entries(map)) {
    out = out.split(`{${key}}`).join(val);
  }
  return out;
}

export function reprocessInFlight(prefix) {
  const key = prefixKey(prefix);
  return Boolean(key && inFlight.has(key));
}

export async function withReprocessFlight(prefix, run) {
  const key = prefixKey(prefix);
  inFlight.add(key);
  try {
    return await run();
  } finally {
    inFlight.delete(key);
  }
}

/**
 * @returns {"proceed"|"blocked"} Every blocked result has already painted visible text.
 */
export function reprocessWaitGate({
  processWait,
  prefix,
  bid,
  note,
  setStatus,
  setProcessWaiting,
  waitingPoll,
  waitFace = false,
}) {
  const key = prefixKey(prefix);
  const bidName = String(bid || key.split("/").filter(Boolean).pop() || "not read");
  const paintBlocked = (text, pathway = false) => {
    if (note) note.textContent = text;
    if (pathway) {
      setStatus?.(text, "versions-status-ok", processNextPointer("versions", "running").panelId, WATCH_PROCESS_LABEL);
    } else {
      setStatus?.(text, "versions-status-ok");
    }
    return "blocked";
  };

  if (reprocessInFlight(key)) {
    return paintBlocked(
      fill(tr("Reprocess for {bid} is already sent — waiting for the answer."), { bid: bidName }),
    );
  }

  const waiting = processWait?.isActive?.() && processWait.rowIsWaiting?.(prefix);
  if (waiting) {
    const run = String(processWait.expectRunId?.() || "").trim();
    if (run) {
      return paintBlocked(
        fill(tr("Check {run} is already running for {bid}."), { run, bid: bidName }),
        true,
      );
    }
    try {
      processWait.clear();
    } catch {
      /* best-effort stale wait cleanup */
    }
    try {
      setProcessWaiting?.(false);
    } catch {
      /* best-effort stale wait cleanup */
    }
    try {
      waitingPoll?.stop?.();
    } catch {
      /* best-effort stale wait cleanup */
    }
  }

  if (!waiting && waitFace) {
    return paintBlocked(
      fill(tr("A check is already running for {bid}."), { bid: bidName }),
      true,
    );
  }
  return "proceed";
}
