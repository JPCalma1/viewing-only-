/**
 * Cross-window pulse for one bid.
 *
 * Window B posts `{ type: "luxon-bid-mutated", prefix, kind, ts }` after a
 * decision, priced BOQ, handoff, or reuse write. Another window on that
 * same prefix publishes `decision:row_added` and re-reads MAI steps.
 * A window on a different project or bid ignores the message.
 */
import { credentialsAreFresh, isAuthEpochStale } from "./credential_session.js";
import * as eventBus from "./event_bus.js";
import { selectBidPrefix } from "./state/prefix_selector.js";
import { isBidBoundPrefix, ownerPrefix } from "./bid_prefix.js";
import { bidContext } from "./state/stores.js";

export const MULTI_WINDOW_CHANNEL = "luxon-multi-window-sync";

function cleanPrefix(prefix) {
  return String(prefix ?? "").trim().replace(/\/+$/, "");
}

/** A signed-out or stale-epoch tab must not send or accept another window's bid pulse. */
function sessionMaySync() {
  return credentialsAreFresh() && !isAuthEpochStale();
}

let _sender = null;
let _senderCtor = null;

function senderChannel(explicit) {
  if (explicit) return explicit;
  const Ctor = typeof BroadcastChannel === "function" ? BroadcastChannel : null;
  if (!Ctor) return null;
  if (_sender && _senderCtor === Ctor) return _sender;
  if (_sender && typeof _sender.close === "function") {
    try {
      _sender.close();
    } catch (err) {
      console.warn("[luxon-multi-window] previous channel close failed", err);
    }
  }
  _sender = new Ctor(MULTI_WINDOW_CHANNEL);
  _senderCtor = Ctor;
  return _sender;
}

/** Tell other windows this bid changed. Returns false when there is nothing to send. */
export function broadcastBidMutation(prefix, kind = "decision", opts = {}) {
  const cleaned = cleanPrefix(prefix);
  if (!cleaned || !sessionMaySync()) return false;
  const channel = senderChannel(opts.channel);
  if (!channel || typeof channel.postMessage !== "function") return false;
  try {
    channel.postMessage({
      type: "luxon-bid-mutated",
      prefix: cleaned,
      kind: String(kind || "decision"),
      ts: Date.now(),
    });
  } catch (err) {
    console.warn("[luxon-multi-window] broadcast failed", err);
    return false;
  }
  return true;
}

async function refetchMaiSteps(prefix) {
  if (!isBidBoundPrefix(prefix)) return null;
  const { resolveGatewayAuth, gatewayUrl } = await import("./gateway_settings.js");
  const { fetchWithDeadline } = await import("./fetch_deadline.js");
  const { readMaiSteps } = await import("./mai_step_read.js");
  const auth = await resolveGatewayAuth();
  if (!auth?.authorization) return null;
  const response = await fetchWithDeadline(
    gatewayUrl(`/v1/decision-space/mai-steps?prefix=${encodeURIComponent(ownerPrefix(prefix))}`),
    {
      mode: "cors",
      cache: "no-store",
      headers: { Authorization: auth.authorization },
    },
  );
  if (!response?.ok) return null;
  const body = await response.json();
  if (!body || typeof body !== "object") return null;
  return readMaiSteps({ ...body, prefix: body.prefix || prefix });
}

/**
 * Listen for mutations from other windows on this bid.
 * @returns {() => void} dispose
 */
export function installMultiWindowSync(opts = {}) {
  const Ctor = opts.Channel || (typeof BroadcastChannel === "function" ? BroadcastChannel : null);
  const channel = opts.channel || (typeof Ctor === "function" ? new Ctor(MULTI_WINDOW_CHANNEL) : null);
  if (!channel) return () => {};
  const bus = opts.eventBus || (typeof window !== "undefined" && window.eventBus) || eventBus;
  const fetchMaiSteps = opts.fetchMaiSteps;
  let live = true;
  const onMessage = (event) => {
    if (!live || !sessionMaySync()) return;
    const data = event && typeof event === "object" && "data" in event ? event.data : event;
    if (!data || data.type !== "luxon-bid-mutated") return;
    const prefix = cleanPrefix(data.prefix);
    let active = "";
    try {
      active = cleanPrefix(
        typeof opts.getActivePrefix === "function"
          ? opts.getActivePrefix()
          : selectBidPrefix(),
      );
    } catch (err) {
      console.warn("[luxon-multi-window] active prefix unread", err);
      return;
    }
    if (!active || !prefix || active !== prefix) return;
    const kind = String(data.kind || "decision");
    if (typeof bus.publish === "function") {
      bus.publish("decision:row_added", { prefix: active, kind, remoteWindow: true });
    }
    if (typeof fetchMaiSteps === "function") {
      Promise.resolve()
        .then(() => fetchMaiSteps(active))
        .catch((err) => {
          console.warn("[luxon-multi-window] MAI steps unread", err);
        });
    }
    if (typeof opts.onRemoteMutation === "function") {
      try {
        opts.onRemoteMutation({ prefix: active, kind });
      } catch (err) {
        console.warn("[luxon-multi-window] remote mutation hook failed", err);
      }
    }
  };
  if (typeof channel.addEventListener === "function") channel.addEventListener("message", onMessage);
  else channel.onmessage = onMessage;
  return function dispose() {
    if (!live) return;
    live = false;
    if (typeof channel.removeEventListener === "function") channel.removeEventListener("message", onMessage);
    if (channel.onmessage === onMessage) channel.onmessage = null;
    if (typeof channel.close === "function") {
      try {
        channel.close();
      } catch (err) {
        console.warn("[luxon-multi-window] channel close failed", err);
      }
    }
  };
}

let _ensured = null;

function liveBrowserChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel !== "function") return false;
  const agent = String(window.navigator?.userAgent || "");
  // Node's BroadcastChannel cannot dispatch into a jsdom window.
  if (/jsdom/i.test(agent)) return false;
  return true;
}

/** One listener per window, including the MAI steps re-read. */
export function ensureWindowSync() {
  if (_ensured) return _ensured;
  if (!liveBrowserChannel()) return () => {};
  _ensured = installMultiWindowSync({ fetchMaiSteps: refetchMaiSteps });
  return _ensured;
}
