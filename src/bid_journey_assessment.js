/** Shared read adapter for the server's per-bid openTrace. No fetch, state or writes.
 * It validates scope and preserves unknowns; it does not authorize any operation.
 * Active local requests remain with their existing operation owner.
 */
import { resolveProcessPrefix, processPrefixFromManifestKey } from "./versions_bid_helpers.js";

const clean = value => String(value || "").trim().replace(/^\/+|\/+$/g, "");
const terminalProcess = new Set(["done", "failed", "partial", "cancelled"]);

export function readBidJourney(row) {
  const raw = row?.openTrace;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { state: "legacy", trace: null, overridesOccupancy: false };
  }
  const prefix = clean(resolveProcessPrefix(row, ""));
  const owner = clean(raw.keyPrefix);
  const snapshot = clean(raw.snapshotKey);
  if ((prefix && owner && prefix !== owner) ||
      (snapshot && (prefix || owner) && processPrefixFromManifestKey(snapshot) !== (prefix || owner))) {
    return { state: "scope_mismatch", trace: null, overridesOccupancy: false };
  }
  const status = String(raw.process?.status || "");
  // unread_trace deliberately uses stored:false. It is not evidence of absence.
  const unread = raw.terminal === "not read" && !raw.stored && !snapshot;
  return {
    state: unread ? "unread" : "read",
    trace: raw,
    processPhase: status === "queued" ? "queued" : status === "running" || raw.terminal === "running" ? "running" : "",
    overridesOccupancy: !unread && terminalProcess.has(status),
  };
}
