import { owningBidApiPrefix } from "./bid_api_prefix.js";
import { isBidBoundPrefix } from "./bid_prefix.js";
import { dropIfGuardMoved, gatewayFetch, guardFetchOpts, isBidMoved } from "./gateway/client.js";

export async function readPulledOutcome(prefix, opts = {}) {
  try {
    const dest = owningBidApiPrefix(prefix);
    if (!isBidBoundPrefix(dest)) throw new Error("Pulled check status could not be read");
    const getOpenBid = opts.getOpenBid || dest;
    const asked = typeof getOpenBid === "function" ? getOpenBid() : getOpenBid;
    const bid = encodeURIComponent(dest);
    const response = await gatewayFetch(
      `/v1/bids/${bid}/sharepoint/pulled-manifest`,
      {},
      { ...guardFetchOpts(getOpenBid, "pulled_outcome"), deadlineMs: 15_000 },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    dropIfGuardMoved(asked, getOpenBid, body);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Unreadable pulled manifest");
    return body;
  } catch (err) {
    if (isBidMoved(err)) throw err;
    throw new Error("Pulled check status could not be read");
  }
}

export function outcomeReading(body) {
  const processStatus = String(body?.process_status || "").trim().toLowerCase();
  if (processStatus === "started" || processStatus === "queued") {
    return {
      state: "auto_queued",
      processStatus,
      runId: String(body?.process_run_id || ""),
      operationId: String(body?.process_operation_id || ""),
      pulledAt: String(body?.ts || ""),
    };
  }
  if (
    processStatus === "debounced"
    || processStatus === "publish_in_flight"
    || processStatus === "runner_unreachable"
    || processStatus === "error"
    || processStatus === "not_attempted"
  ) {
    return {
      state: "auto_not_started",
      processStatus,
      detail: String(body?.process_detail || ""),
      pulledAt: String(body?.ts || ""),
    };
  }
  return null;
}

export function outcomeReason(reading, tr) {
  const t = typeof tr === "function" ? tr : (text) => text;
  switch (reading?.processStatus) {
    case "debounced":
      return t("a check was asked for moments ago");
    case "publish_in_flight":
      return t("another check is still running");
    case "runner_unreachable":
      return t("the check runner could not be reached");
    case "error":
      return `${t("the check could not start")}${reading.detail ? `: ${reading.detail}` : ""}`;
    case "not_attempted":
      return t("no automatic check was asked for");
    default:
      return "";
  }
}
