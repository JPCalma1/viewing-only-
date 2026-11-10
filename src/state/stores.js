/**
 * Nanostores read-model — Track B of `app/docs/UI_SDK_ADOPTION_PLAN.md`.
 *
 * The viewer's `event_bus.js` is a fire-and-forget pub/sub: it fans a
 * payload out to live subscribers and then forgets it. A panel that mounts
 * *after* a `bid:context_changed` publish has no way to read the current
 * value — it must wait for the next publish. That gap is exactly the
 * boilerplate Track B removes.
 *
 * These nanostores atoms are a tiny **read model** layered on top of the
 * bus: `bridgeEventBusToStores()` mirrors a small allow-list of bus topics
 * into atoms that RETAIN their latest value. New panels can then
 * `bidContext.get()` synchronously or `.subscribe()` for changes — no
 * bespoke caching per panel.
 *
 * The store owns the open bid; the bus announces it (PHASE_40_ONE_PATH.md §4
 * rule 7). `state/open_bid.setOpenBid` is the only writer of `bidContext` and the
 * only publisher of `bid:context_changed`: it applies the payload here
 * ({@link applyBidContextPayload}), then publishes it stamped. The bridge below
 * still mirrors an unstamped publish (the one-train runtime fallback), so the
 * other topics stay one-way bus -> store.
 */
import { atom, computed } from "nanostores";
import * as eventBus from "../event_bus.js";
import { planNextActions } from "../next_action.js";
import { preserveOpenStamps, sameBidIdentity } from "../open_stamps.js";
import { readFffWipStreams } from "../platform_fff_wip.js";
import { readRcd, rcdPlannerInput } from "../rcd_model.js";
import { openedPrefixFromContext, rcdAcceptedForBid, rcdKeptForOpenedPrefix } from "../rcd_bid_match.js";
import { setSseBusPublish } from "../sse_dispatcher.js";

// The command registry lives in its own pure module but is re-exported here
// so the DFMA spine has a single "live state" import surface (the plan calls
// for one state source feeding nav, posture, and the command bar).
export {
  commandRegistry,
  createCommandRegistry,
  COMMAND_GROUPS,
} from "./command_registry.js";

/** Latest `bid:context_changed` payload (project/bid/keyPrefix/...), or null. */
export const bidContext = atom(/** @type {object|null} */ (null));

/** Non-enumerable mark `setOpenBid` puts on every payload it publishes (never spread or serialised). */
export const OPEN_BID_STAMP = Symbol.for("luxon.openBid.writer");

/** Latest `decision:row_added` payload, or null. */
export const lastDecision = atom(/** @type {object|null} */ (null));

/** Latest `ingest:row_added` payload, or null. */
export const lastIngest = atom(/** @type {object|null} */ (null));

/** Highest `params:saved` version seen this session (0 = none yet). */
export const paramsVersion = atom(0);

/* -------------------------------------------------------------------------- */
/* DFMA decide-loop spine state (Wave 0 of the Decide-Loop Spine plan)        */
/* -------------------------------------------------------------------------- */

/**
 * The four spine stages, in loop order. Re-hosting the legacy panels under
 * these four containers is what makes the platform read as one DFMA loop.
 */
export const STAGES = Object.freeze(["bring_in", "understand", "decide", "issue"]);

/**
 * The 3D canvas (Understand) is the app's anchor and is always present, so
 * an existing-bid session resumes there rather than on an empty Bring-in tab.
 */
const DEFAULT_STAGE = "understand";

/**
 * Latest DFMA Coordination Kernel snapshot (the kernel's derived state:
 * `releaseGate`, `waveGate`, `lanes`, `runtime`, …), or null before the first
 * refresh. Fed by `dfma:coordination_state_updated`; this is the single live
 * source the posture pill and gate deep-links read instead of each computing
 * their own copy (kills the primary/mirror duplication called out in the
 * surface inventory).
 */
export const dfmaState = atom(/** @type {object|null} */ (null));

/** Which spine stage is in focus: one of {@link STAGES}. */
export const activeStage = atom(/** @type {string} */ (DEFAULT_STAGE));

/**
 * Reuse ratio KPI (`I_s / M_t` — scene instances over manufacturable types),
 * or null when no crystallization snapshot is loaded. Set imperatively from
 * the metrics view via {@link setReuseRatio}; there is no bus topic for it.
 */
export const reuseRatio = atom(/** @type {number|null} */ (null));

/**
 * Normalized Reference Condition Data descriptor for the loaded project (see
 * `rcd_model.js`). Set imperatively from the manifest via {@link setRcd} when a
 * publish advertises `viewer.rcd`. Always holds a descriptor object (never
 * null) so the read-only RCD window can render an honest "no baseline yet"
 * state. This is the data the runtime planner is grounded in — the spine
 * surfaces it so operators can see what the runtime effects are based on.
 */
export const rcdDescriptor = atom(/** @type {import("../rcd_model.js").RcdDescriptor} */ (readRcd(null)));

/**
 * Vendor climb probe snapshot (global catalog master-data ladder). Fed by
 * `vendor_climb_probe.js` — optional input to {@link nextActionPlan}.
 * Shape: `{ status, rungs, selfRegPending, probedAt, … }` or null before probe.
 */
export const vendorClimbState = atom(/** @type {object|null} */ (null));

/** @param {object|null|undefined} state */
export function setVendorClimbState(state) {
  vendorClimbState.set(state && typeof state === "object" ? state : null);
  return vendorClimbState.get();
}

/**
 * True while Versions Process poll is waiting for an openable snapshot.
 * Surfaces in Suggested next / waiting chips even when Versions is closed.
 */
export const processWaiting = atom(false);

/** Spaces keyPrefix the active Process wait is for (scoped chrome). */
export const processWaitingPrefix = atom("");

/** Dry / live run the wait is watching — replayed if Versions mounts late. */
export const processWaitingRunId = atom("");

/**
 * @param {boolean} waiting
 * @param {string|{ prefix?: string, runId?: string, expectRunId?: string }} [prefixOrOpts]
 */
export function setProcessWaiting(waiting, prefixOrOpts) {
  const on = Boolean(waiting);
  processWaiting.set(on);
  if (!on) {
    processWaitingPrefix.set("");
    processWaitingRunId.set("");
    return processWaiting.get();
  }
  const prefix =
    typeof prefixOrOpts === "string"
      ? prefixOrOpts.trim()
      : String(prefixOrOpts?.prefix || "").trim();
  const runId =
    typeof prefixOrOpts === "object" && prefixOrOpts
      ? String(prefixOrOpts.runId || prefixOrOpts.expectRunId || "").trim()
      : "";
  if (prefix) processWaitingPrefix.set(prefix);
  if (runId) processWaitingRunId.set(runId);
  return processWaiting.get();
}

/**
 * True when the selected bid has upload receipts but no openable snapshot yet.
 * Blocks false Governance / release-gate "next" until Process publishes.
 */
export const bidNeedsProcess = atom(false);

/** @param {boolean} needs */
export function setBidNeedsProcess(needs) {
  bidNeedsProcess.set(Boolean(needs));
  return bidNeedsProcess.get();
}

/**
 * True when Versions lists at least one openable (published) snapshot.
 * After Process finishes, Recommended next is Open published bid until Open.
 */
export const bidHasOpenable = atom(false);

/** @param {boolean} has */
export function setBidHasOpenable(has) {
  bidHasOpenable.set(Boolean(has));
  return bidHasOpenable.get();
}

/**
 * True once the picked bid's Versions list has actually answered (or come back
 * empty). False after a bid switch until then — and for good when /versions
 * times out — so `bidHasOpenable === false` is not read as "no published
 * version" before anyone knows (Phase 6 stage hold).
 */
export const bidOpenableKnown = atom(false);

/** @param {boolean} known */
export function setBidOpenableKnown(known) {
  bidOpenableKnown.set(Boolean(known));
  return bidOpenableKnown.get();
}

/**
 * Live parts_bank.part_types from loop_context (Platform Command refresh).
 * null = unknown (do not invent emptiness); 0 = honest empty bank.
 * Waiting chips / Suggested next graduate STEP on Number > 0.
 * @type {import("nanostores").WritableAtom<number|null>}
 */
export const partsBankPartTypes = atom(/** @type {number|null} */ (null));

/** @param {unknown} value @returns {number|null} */
export function setPartsBankPartTypes(value) {
  if (value == null || value === "") {
    partsBankPartTypes.set(null);
    return null;
  }
  const n = Number(value);
  partsBankPartTypes.set(Number.isFinite(n) && n >= 0 ? n : null);
  return partsBankPartTypes.get();
}

/**
 * The engine's ranked next-best actions from the **last publish**
 * (`manifest.viewer.nextActions.actions`) — the server-authored twin of the
 * live {@link nextActionPlan}, re-derived by the publish from the same posture
 * and written to `runtime_next_actions.csv`. Read-only history: it lets a
 * returning operator see *what the last publish proposed* alongside the live
 * hint, without re-running the loop. Set via {@link setPublishedNextActions}.
 * @type {import("nanostores").WritableAtom<Array<object>>}
 */
export const publishedNextActions = atom(/** @type {Array<object>} */ ([]));

/**
 * Whether the signed-in principal can author SOS RCD (operator+). Fed from
 * {@link setPlannerCanApprove} after `/v1/me`. When ACL is off or unknown,
 * defaults to true so Next copy stays optimistic.
 * @type {import("nanostores").WritableAtom<boolean>}
 */
export const plannerCanApprove = atom(true);

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function setPlannerCanApprove(value) {
  plannerCanApprove.set(value !== false);
  return plannerCanApprove.get();
}

/**
 * Live fused runtime objective (CER-P0/P2 — `runtime_objective_json` shape:
 * `scorePercent`, `band`, `axes[]`, `topDeltas[]`, `headlineKpi`), or null
 * before the first compute/push. ONE atom fed three ways so the surface stays
 * consistent: the identity header's per-bid readiness fetch, a server
 * `runtime_objective_changed` SSE push (fanned onto the bus below), and the
 * chat envelope's compute. The objective widget renders it; this is the
 * continuous health surface CER-P2 promises. Set via {@link setRuntimeObjective}.
 */
export const runtimeObjective = atom(/** @type {object|null} */ (null));

/**
 * Set the live runtime objective. Accepts a `runtime_objective_json`-shaped
 * object; anything without a usable numeric score collapses to null so the
 * widget renders an honest "no objective yet" rather than a garbage number.
 * @param {unknown} obj
 * @returns {object|null}
 */
export function setRuntimeObjective(obj) {
  const ok =
    obj &&
    typeof obj === "object" &&
    (Number.isFinite(Number(/** @type {any} */ (obj).scorePercent)) ||
      Number.isFinite(Number(/** @type {any} */ (obj).score)));
  runtimeObjective.set(ok ? /** @type {object} */ (obj) : null);
  return runtimeObjective.get();
}

/**
 * Release-gate status derived from the kernel snapshot ("pass"/"fail"/…), or
 * null. A computed so the posture pill recomputes only when the kernel state
 * actually changes.
 */
export const dfmaGate = computed(dfmaState, (s) => {
  const status = s && typeof s === "object" && s.releaseGate && s.releaseGate.status;
  return status ? String(status) : null;
});

/**
 * Set the active spine stage, ignoring unknown values. Returns the resulting
 * stage so callers can confirm the move took.
 * @param {unknown} stage
 * @returns {string}
 */
export function setActiveStage(stage) {
  const s = String(stage == null ? "" : stage).trim();
  if (STAGES.includes(s)) activeStage.set(s);
  return activeStage.get();
}

/**
 * Set the reuse ratio KPI. Non-finite or negative inputs clear it to null so
 * the pill never renders a garbage number.
 * @param {unknown} value
 * @returns {number|null}
 */
export function setReuseRatio(value) {
  const v = Number(value);
  reuseRatio.set(Number.isFinite(v) && v >= 0 ? v : null);
  return reuseRatio.get();
}

/**
 * Set the RCD descriptor from a raw source (typically `manifest.viewer.rcd`).
 * Normalizes via {@link readRcd}, so callers can pass through whatever the
 * publish advertised — or nothing, which yields the honest "no baseline" state.
 * @param {unknown} source
 * @returns {import("../rcd_model.js").RcdDescriptor}
 */
export function setRcd(source) {
  if (source == null) {
    rcdDescriptor.set(readRcd(null));
    return rcdDescriptor.get();
  }
  const opened = openedPrefixFromContext(bidContext.get());
  const accepted = rcdAcceptedForBid(source, opened);
  if (accepted) {
    rcdDescriptor.set(readRcd(accepted));
    return rcdDescriptor.get();
  }
  const current = rcdDescriptor.get();
  if (rcdKeptForOpenedPrefix(current, opened)) return current;
  rcdDescriptor.set(readRcd(null));
  return rcdDescriptor.get();
}

/**
 * Set the published next-action advisory from the manifest
 * (`viewer.nextActions.actions`). Keeps only well-formed action objects; a
 * missing/short manifest yields an empty list (the honest "no last-publish
 * advisory" state). Read-only — these are a record, not the live actuator.
 * @param {unknown} list
 * @returns {Array<object>}
 */
export function setPublishedNextActions(list) {
  const arr = Array.isArray(list)
    ? list.filter((a) => a && typeof a === "object" && a.id)
    : [];
  publishedNextActions.set(arr);
  return publishedNextActions.get();
}

/**
 * Runtime next-best-action plan — the "what should happen next" the spine
 * surfaces. A computed over the live state sources so it recomputes the moment
 * the kernel posture, reuse KPI, or loaded bid changes: this is the mechanism
 * that makes the loop runtime-driven rather than user-driven. The planner is
 * pure (`next_action.js`); session-signals and RCD are additional optional
 * inputs the planner already supports and that later commits can feed in.
 */
export const nextActionPlan = computed(
  [dfmaState, reuseRatio, bidContext, rcdDescriptor, plannerCanApprove, vendorClimbState],
  (dfma, reuse, ctx, rcd, canApprove, vendorClimb) => {
    // FFF gravity (FFF_GRAVITY.md): the cached Production Command streams are
    // an additive planner input — read at recompute time (the cache refreshes
    // with the command payload; dfmaState changes on the same beat).
    const fffCache = readFffWipStreams();
    return planNextActions({
      dfma,
      reuseRatio: reuse,
      bidContext: ctx,
      rcd: rcdPlannerInput(rcd),
      canApprove: Boolean(canApprove),
      vendorClimb,
      fffStreams: fffCache.streams,
      fffPatternGreen: fffCache.patternGreen,
    });
  },
);

/**
 * Human-readable "project/bid" label derived from `bidContext`. Empty
 * string when nothing is loaded. Demonstrates a nanostores computed —
 * recomputed only when `bidContext` changes.
 */
export const bidLabel = computed(bidContext, (ctx) => {
  if (!ctx || typeof ctx !== "object") return "";
  const project = String(ctx.project || "").trim();
  const bid = String(ctx.bid || "").trim();
  if (project && bid) return `${project}/${bid}`;
  return project || bid || "";
});

/**
 * Apply a `bid:context_changed` payload to the store: same-bid payloads keep the Open stamps
 * (open_stamps.preserveOpenStamps), the parts count and the RCD descriptor follow the bid.
 * Called by `state/open_bid.setOpenBid` (and the bridge's fallback mirror) — no other writer.
 * @param {object|null|undefined} payload
 */
export function applyBidContextPayload(payload) {
  const next = payload && typeof payload === "object" ? payload : null;
  const prev = bidContext.get();
  const merged = next ? preserveOpenStamps(prev, next) : null;
  bidContext.set(merged);
  // Parts count is per-bid — keep it on same-identity soft activate.
  if (!sameBidIdentity(prev, merged)) partsBankPartTypes.set(null);
  const opened = openedPrefixFromContext(merged);
  const current = rcdDescriptor.get();
  const kept = rcdKeptForOpenedPrefix(current, opened);
  if (kept !== current) rcdDescriptor.set(kept || readRcd(null));
  return merged;
}

/**
 * Mirror the event bus into the atoms above. One-way and idempotent;
 * returns a dispose function that removes every subscription. Inject a
 * `subscribe` for tests.
 * @param {{subscribe?: (topic: string, fn: Function) => Function}} [opts]
 * @returns {() => void}
 */
export function bridgeEventBusToStores({ subscribe = eventBus.subscribe } = {}) {
  // Phase 5: lazy-load the foreign-snapshot release hooks (covers non-panes
  // layouts too; dynamic keeps the module out of the entry chunk).
  void import("../stale_bid_snapshot.js");
  // PHASE_40 2.1: every drawer open is counted on the friction feed — lazy for the same reason.
  void import("../panel_open_signal.js");
  // PHASE_40 1.5: the one writer and its unstamped-publish check (lazy, off the entry).
  void import("./open_bid.js");
  const unsubs = [
    // A stamped payload was already applied by setOpenBid; mirror only the unstamped (fallback) path.
    subscribe("bid:context_changed", (payload) => {
      if (!payload?.[OPEN_BID_STAMP]) applyBidContextPayload(payload);
    }),
    subscribe("decision:row_added", (payload) => {
      lastDecision.set(payload && typeof payload === "object" ? payload : null);
    }),
    subscribe("ingest:row_added", (payload) => {
      lastIngest.set(payload && typeof payload === "object" ? payload : null);
    }),
    subscribe("params:saved", (payload) => {
      const v = Number(payload && payload.version);
      if (Number.isFinite(v) && v > 0) paramsVersion.set(v);
    }),
    // The kernel publishes `{ state, changeSummary }` on the bus; mirror the
    // derived `state` into `dfmaState` so any reader sees the latest snapshot
    // synchronously. main.js also calls _refreshDfmaKernel() on each SSE frame,
    // which closes the up-to-15s gap between an orchestrator event and the
    // posture/badges updating.
    subscribe("dfma:coordination_state_updated", (payload) => {
      if (payload && typeof payload === "object" && "state" in payload) {
        const s = payload.state;
        dfmaState.set(s && typeof s === "object" ? s : null);
      } else {
        dfmaState.set(payload && typeof payload === "object" ? payload : null);
      }
    }),
    // CER-P2: the gateway pushes a `runtime_objective_changed` SSE frame when
    // the fused objective moves; the SSE dispatcher fans it onto the bus (it
    // owns no bus dependency — see setSseBusPublish below), and we mirror the
    // objective into the live atom so the header widget + chat envelope update
    // without a chat turn or a republish reload.
    subscribe("runtime:objective_changed", (payload) => {
      const obj =
        payload && typeof payload === "object"
          ? payload.objective || payload
          : null;
      setRuntimeObjective(obj);
    }),
  ];
  // Hand the SSE dispatcher a publisher so its default
  // `runtime_objective_changed` handler can fan frames onto the bus without
  // importing the bus (keeps `sse_dispatcher.js` pure + main.js untouched).
  try {
    setSseBusPublish(eventBus.publish);
  } catch {
    /* best-effort wiring */
  }
  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* unsubscribe is idempotent */
      }
    }
  };
}

/** Reset every atom to its initial value. Test/teardown hook. */
export function resetStores() {
  bidContext.set(null);
  lastDecision.set(null);
  lastIngest.set(null);
  paramsVersion.set(0);
  dfmaState.set(null);
  reuseRatio.set(null);
  rcdDescriptor.set(readRcd(null));
  publishedNextActions.set([]);
  runtimeObjective.set(null);
  vendorClimbState.set(null);
  processWaiting.set(false);
  processWaitingPrefix.set("");
  processWaitingRunId.set("");
  bidNeedsProcess.set(false);
  bidHasOpenable.set(false);
  bidOpenableKnown.set(false);
  partsBankPartTypes.set(null);
  activeStage.set(DEFAULT_STAGE);
}
