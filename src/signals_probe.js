/**
 * Signal probe — the thin, impure binding that feeds the pure
 * `state/signals.js` accumulator from the app's *existing* channels and exposes
 * the running scorecard on `window.__luxonSignals` (a diagnostic global, in the
 * same spirit as `window.__luxon_viewer__`).
 *
 * It is HEADLESS by design: it adds no shell region and no drawer panel, so the
 * UI surface budget (`app/docs/UI_SURFACE_INVENTORY.md` §1/§2 and its guard
 * spec) is completely untouched. Nothing here renders; it only listens.
 *
 * It listens only — it adds NO shell region and NO drawer panel, so the UI
 * surface budget is untouched. (It does subscribe to a few app event-bus
 * topics, including the coach + workspace families below; subscribing is
 * invisible to the surface budget.)
 *
 * Sources:
 *   • event bus  — ingest / decision / dfma_state / bid_context / params /
 *                  open_panel / coach:* / workspace:* / autonomy:*
 *   • command registry `onRun` — command-bar adoption + feature reach
 *   • activeStage + reuseRatio + rcdDescriptor nanostores — loop flow,
 *     the reuse KPI, and whether a project RCD baseline was ingested
 *
 * Console output is OFF by default. Pass `logOnExit:true` (wired to `?signals=1`
 * in main.js) to print one compact summary line on `pagehide`. Everything is
 * reversible through the returned `dispose()`.
 */
import * as eventBus from "./event_bus.js";
import {
  activeStage,
  reuseRatio,
  rcdDescriptor,
  commandRegistry,
} from "./state/stores.js";
import { createSignalSession } from "./state/signals.js";

/**
 * Mount the probe. All dependencies are injectable so the binding is testable
 * without a real DOM/window.
 *
 * @param {{
 *   bus?: { subscribe: (topic: string, fn: Function) => () => void },
 *   stage?: { get?: () => unknown, listen?: (fn: Function) => () => void },
 *   reuse?: { get?: () => unknown, listen?: (fn: Function) => () => void },
 *   rcd?: { get?: () => unknown, listen?: (fn: Function) => () => void },
 *   registry?: { onRun?: (fn: Function) => () => void },
 *   now?: () => number,
 *   expose?: boolean,
 *   logOnExit?: boolean,
 *   target?: any,
 * }} [opts]
 * @returns {() => void} dispose
 */
export function mountSignalProbe({
  bus = eventBus,
  stage = activeStage,
  reuse = reuseRatio,
  rcd = rcdDescriptor,
  registry = commandRegistry,
  now,
  expose = true,
  logOnExit = false,
  target = typeof window !== "undefined" ? window : null,
} = {}) {
  const session = createSignalSession({ now });
  /** @type {Array<() => void>} */
  const unsubs = [];

  function subBus(topic, kind) {
    if (!bus || typeof bus.subscribe !== "function") return;
    unsubs.push(bus.subscribe(topic, (payload) => session.record(kind, payload)));
  }

  subBus("ingest:row_added", "ingest");
  subBus("decision:row_added", "decision");
  subBus("dfma:coordination_state_updated", "dfma_state");
  subBus("bid:context_changed", "bid_context");
  subBus("params:saved", "params_saved");
  subBus("request:open_panel", "open_panel");
  // First-run coach (Track D). One topic per kind so the payload shape is
  // irrelevant; lets the scorecard show a coached run moved the funnel.
  subBus("coach:step_completed", "coach_step");
  subBus("coach:journey_completed", "coach_journey");
  // Integration workspace journey. Identity + connect + bidirectional file
  // movement, so the scorecard can prove the SharePoint <-> Luxon path ran.
  subBus("workspace:session_open", "workspace_open");
  subBus("workspace:connected", "workspace_connect");
  subBus("workspace:files_pulled", "workspace_files_pulled");
  subBus("workspace:files_pushed", "workspace_files_pushed");
  subBus("workspace:files_downloaded", "workspace_files_downloaded");
  // Document-control depth (Alt A): revision awareness, parts-bank reuse, and
  // send-back conflict resolution, so the scorecard can grade lineage depth.
  subBus("workspace:revision_flagged", "workspace_revision_flagged");
  subBus("workspace:reuse_surfaced", "workspace_reuse_surfaced");
  // Reuse-galaxy engagement: the operator clicked a manufacturable type to
  // inspect its reuse class / merge candidates. A deliberate "understand the
  // reuse landscape" action, so the previously drawer-only galaxy now feeds the
  // loop's signal layer instead of being invisible to it.
  subBus("reuse:explored", "reuse_explored");
  // Runtime Autonomy: the engine surfacing a next-best action (`proposed`) and
  // the operator acting on it (`accepted`), so the scorecard can grade how
  // runtime-driven the session was.
  subBus("autonomy:proposed", "autonomy_proposed");
  subBus("autonomy:accepted", "autonomy_accepted");
  subBus("autonomy:steered", "autonomy_steered");
  if (bus && typeof bus.subscribe === "function") {
    unsubs.push(
      bus.subscribe("workspace:files_pushed", (payload) => {
        if (payload && payload.conflictResolved) {
          session.record("workspace_conflict_resolved", payload);
        }
      }),
    );
  }

  if (registry && typeof registry.onRun === "function") {
    unsubs.push(
      registry.onRun((e) =>
        session.record("command", {
          id: e && e.id,
          ok: !(e && e.ok === false),
        }),
      ),
    );
  }

  // Seed the loop origin from the current stage, then listen for real
  // navigations only. nanostores `.listen` (unlike `.subscribe`) does NOT fire
  // immediately, so we won't double-count the seed.
  if (stage && typeof stage.get === "function") {
    session.record("stage", { stage: stage.get() });
  }
  if (stage && typeof stage.listen === "function") {
    unsubs.push(stage.listen((v) => session.record("stage", { stage: v })));
  }
  if (reuse && typeof reuse.get === "function") {
    const v0 = reuse.get();
    if (v0 != null) session.record("reuse", { value: v0 });
  }
  if (reuse && typeof reuse.listen === "function") {
    unsubs.push(
      reuse.listen((v) => {
        if (v != null) session.record("reuse", { value: v });
      }),
    );
  }
  // RCD baseline: seed from the current descriptor, then listen for real
  // ingestions only. `.listen` (unlike `.subscribe`) does NOT fire immediately,
  // so the empty `{ present: false }` default won't emit a false positive.
  function recordRcdSeen(descriptor) {
    if (descriptor && descriptor.present) {
      session.record("rcd_seen", {
        status: descriptor.status,
        totalParams: descriptor.totalParams,
      });
    }
  }
  if (rcd && typeof rcd.get === "function") {
    recordRcdSeen(rcd.get());
  }
  if (rcd && typeof rcd.listen === "function") {
    unsubs.push(rcd.listen((d) => recordRcdSeen(d)));
  }

  // Callable handle (window.__luxonSignals()) with named methods.
  const handle = () => session.summary();
  handle.summary = () => session.summary();
  handle.raw = () => session.raw();
  handle.reset = () => session.reset();

  if (expose && target) target.__luxonSignals = handle;

  let onExit = null;
  if (logOnExit && target && typeof target.addEventListener === "function") {
    onExit = () => {
      try {
        // eslint-disable-next-line no-console
        console.info("[luxon-signals]", JSON.stringify(session.summary()));
      } catch {
        // logging is best-effort; never let it break teardown.
      }
    };
    target.addEventListener("pagehide", onExit);
  }

  return function dispose() {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // unsubscribe handles are idempotent
      }
    }
    if (onExit && target && typeof target.removeEventListener === "function") {
      target.removeEventListener("pagehide", onExit);
    }
    if (expose && target && target.__luxonSignals === handle) {
      try {
        delete target.__luxonSignals;
      } catch {
        target.__luxonSignals = undefined;
      }
    }
  };
}

export default mountSignalProbe;
