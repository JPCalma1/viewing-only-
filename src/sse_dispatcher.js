/**
 * S8-A4 — Pure SSE frame parser + event dispatcher.
 *
 * The viewer subscribes to the gateway's SSE stream
 * (``/v1/orchestrator/sse``) for live updates. Before this module the
 * SSE consumer in main.js only knew how to react to the ``run``
 * payload from the orchestrator (AE-D8). The construction-OS runtime
 * surface needs to react to more event kinds:
 *
 *   - orchestrator_run     (existing)
 *   - proposal_landed      (a new proposal row appeared on the bid)
 *   - decision_recorded    (a reviewer accepted / rejected / etc.)
 *   - parameter_changed    (a parametric proposer suggested a value)
 *   - vendor_status_changed(vendor on-time-rate or availability moved)
 *
 * Rather than scatter more ``if`` branches across main.js, this module
 * holds a small registry of named handlers. The viewer registers a
 * handler per event kind; the parser deduplicates frame parsing.
 *
 * Pure: zero DOM, zero fetch, zero xeokit. Fully unit-testable.
 *
 * Gateway compatibility: the gateway today emits ``event: <kind>`` and
 * ``data: <json>`` (RFC 6202). When the gateway omits the ``event:``
 * field (the AE-D8 default) we default to ``"orchestrator_run"`` so
 * the historical behaviour is preserved. New event kinds are opt-in.
 */

/** Default event name used when an SSE frame omits the ``event:`` line. */
export const DEFAULT_EVENT_NAME = "orchestrator_run";

/** Known event kinds the viewer reacts to. Frames with an unknown
 *  kind are still parsed and surfaced via ``onUnknown`` so future
 *  gateway changes don't get silently dropped. */
export const KNOWN_EVENT_KINDS = Object.freeze([
  "orchestrator_run",
  "proposal_landed",
  "decision_recorded",
  "parameter_changed",
  "vendor_status_changed",
  "release_signoff_requested",
  "release_signoff_approved",
  "runtime_objective_changed",
]);

/**
 * Optional bus publisher, injected by the viewer at startup
 * (`state/stores.js` → `setSseBusPublish(eventBus.publish)`). Kept as an
 * injected hook rather than a hard import so this module stays pure (zero
 * DOM/fetch/bus) and unit-testable. When set, the default
 * `runtime_objective_changed` handler fans the frame onto the bus so a
 * non-frozen store can mirror it — no edit to the frozen SSE consumer needed.
 * @type {((topic: string, payload: unknown) => void) | null}
 */
let _busPublish = null;

/**
 * Register (or clear, with null) the bus publisher used to fan
 * `runtime_objective_changed` frames. Idempotent.
 * @param {((topic: string, payload: unknown) => void) | null} fn
 */
export function setSseBusPublish(fn) {
  _busPublish = typeof fn === "function" ? fn : null;
}

/**
 * Parse one raw SSE frame (string ending with ``\n\n``) into a
 * structured event. Returns ``null`` for frames the parser cannot
 * make sense of (no ``data:`` line, malformed JSON).
 *
 * @param {string} frame
 * @returns {{ event: string, payload: unknown } | null}
 */
export function parseSseFrame(frame) {
  if (typeof frame !== "string" || !frame.trim()) return null;
  let eventName = "";
  const dataLines = [];
  for (const line of frame.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (!dataLines.length) return null;
  let payload;
  try {
    payload = JSON.parse(dataLines.join("\n"));
  } catch {
    return null;
  }
  return { event: eventName || DEFAULT_EVENT_NAME, payload };
}

/**
 * Build a dispatcher that fans parsed frames out to named handlers.
 *
 * @param {object} handlers map of (event name) -> (payload) => void
 *   Special keys:
 *     ``close``     called with the raw payload when the stream signals close
 *     ``onUnknown`` called for any event kind not present in the map
 *     ``onParseError`` called when a frame can't be parsed
 * @returns {(frame: string) => string | null} the dispatch function,
 *   returning the event name it dispatched (or ``null`` on parse miss)
 *   so callers can assert / log.
 */
export function createSseDispatcher(handlers = {}) {
  const safe = (name) => (typeof handlers[name] === "function" ? handlers[name] : null);
  return function dispatch(frame) {
    const parsed = parseSseFrame(frame);
    if (!parsed) {
      const onParseError = safe("onParseError");
      if (onParseError) {
        try {
          onParseError(frame);
        } catch {
          /* handlers must not break the consumer */
        }
      }
      return null;
    }
    const { event, payload } = parsed;
    const handler = safe(event);
    if (handler) {
      try {
        handler(payload);
      } catch {
        /* handler errors are isolated */
      }
      return event;
    }
    if (event === "close") {
      // No registered close handler — still surface to onUnknown so
      // callers that care can react.
      const onUnknown = safe("onUnknown");
      if (onUnknown) {
        try {
          onUnknown({ event, payload });
        } catch {
          /* ignore */
        }
      }
      return event;
    }
    const onUnknown = safe("onUnknown");
    if (onUnknown) {
      try {
        onUnknown({ event, payload });
      } catch {
        /* ignore */
      }
    }
    return event;
  };
}

/**
 * Convenience: build the canonical handler map for the viewer. Each
 * field is optional; passing ``null`` / undefined for any slot is a
 * no-op for that event. Use ``onAny`` to react to every parsed event
 * (e.g. to flip a "live" indicator in the runtime telemetry strip).
 */
export function buildViewerSseHandlers({
  onOrchestratorRun = null,
  onProposalLanded = null,
  onDecisionRecorded = null,
  onParameterChanged = null,
  onVendorStatusChanged = null,
  onReleaseSignoffRequested = null,
  onReleaseSignoffApproved = null,
  onRuntimeObjectiveChanged = null,
  onClose = null,
  onUnknown = null,
  onParseError = null,
  onAny = null,
} = {}) {
  function wrap(fn) {
    if (typeof fn !== "function") return null;
    return (payload) => {
      try {
        if (typeof onAny === "function") onAny({ payload });
      } catch {
        /* never block the real handler */
      }
      fn(payload);
    };
  }
  // `runtime_objective_changed` defaults to fanning the frame onto the bus
  // (when a publisher was injected) so the live-objective store updates with
  // no handler wired in the frozen main.js consumer. An explicit handler, when
  // provided, overrides the default.
  const objectiveHandler =
    typeof onRuntimeObjectiveChanged === "function"
      ? wrap(onRuntimeObjectiveChanged)
      : (payload) => {
          if (_busPublish) {
            try {
              _busPublish("runtime:objective_changed", payload);
            } catch {
              /* bus fan-out is best-effort */
            }
          }
        };
  return {
    orchestrator_run: wrap(onOrchestratorRun),
    proposal_landed: wrap(onProposalLanded),
    decision_recorded: wrap(onDecisionRecorded),
    parameter_changed: wrap(onParameterChanged),
    vendor_status_changed: wrap(onVendorStatusChanged),
    release_signoff_requested: wrap(onReleaseSignoffRequested),
    release_signoff_approved: wrap(onReleaseSignoffApproved),
    runtime_objective_changed: objectiveHandler,
    close: typeof onClose === "function" ? onClose : null,
    onUnknown: typeof onUnknown === "function" ? onUnknown : null,
    onParseError: typeof onParseError === "function" ? onParseError : null,
  };
}
