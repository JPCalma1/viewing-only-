/**
 * Axonometric-cadence probe — the thin, impure binding that feeds the pure
 * `state/axonometric_cadence.js` accumulator from the app's existing event-bus
 * channels and exposes the running cadence scorecard on
 * `window.__luxonAxoCadence` (a diagnostic global, same spirit as
 * `window.__luxonSignals`).
 *
 * It is HEADLESS by design: it adds no shell region and no drawer panel, so the
 * UI surface budget (`app/docs/UI_SURFACE_INVENTORY.md`) is untouched. Nothing
 * here renders; it only listens.
 *
 * Sources (all already published elsewhere — this only listens):
 *   • `view:projection_changed`            — the ortho/perspective toggle (behaviour)
 *   • `decision:row_added`                 — a committed decision (outcome-link)
 *   • `dfma:coordination_state_updated`    — release-gate transitions (outcome-link)
 *
 * Role attribution: resolved once at mount via `getUserRole()` (best-effort) and
 * attached to every record, so the scorecard can answer "which role has the
 * strongest axonometric coordination cadence?". Each event may also carry its
 * own `roleId`, which wins over the mount-time default.
 *
 * Console output is OFF by default. Pass `logOnExit:true` (wired to `?axo=1` in
 * main.js) to print one compact summary line on `pagehide`. Everything is
 * reversible through the returned `dispose()`.
 */
import * as eventBus from "./event_bus.js";
import { createAxonometricCadence } from "./state/axonometric_cadence.js";
import { getUserRole } from "./role_detection.js";

function _resolveRoleId() {
  try {
    // role_detection reads localStorage; never let role resolution break the
    // probe. Role is advisory — the cadence still works under "unknown".
    const r = getUserRole();
    return r && r.roleId ? String(r.roleId) : null;
  } catch {
    return null;
  }
}

/**
 * Pull a release-gate status out of either a kernel `{ state }` payload or a
 * bare state object. Returns "" when none is present.
 * @param {unknown} payload
 * @returns {string}
 */
function gateStatusOf(payload) {
  if (!payload || typeof payload !== "object") return "";
  const p = /** @type {Record<string, any>} */ (payload);
  const state = p.state && typeof p.state === "object" ? p.state : p;
  const status = state && state.releaseGate && state.releaseGate.status;
  return status ? String(status) : "";
}

/**
 * Mount the probe. All dependencies are injectable so the binding is testable
 * without a real DOM/window.
 *
 * @param {{
 *   bus?: { subscribe: (topic: string, fn: Function) => () => void },
 *   roleId?: string,
 *   now?: () => number,
 *   expose?: boolean,
 *   logOnExit?: boolean,
 *   target?: any,
 * }} [opts]
 * @returns {() => void} dispose
 */
export function mountAxonometricCadenceProbe({
  bus = eventBus,
  roleId,
  now,
  expose = true,
  logOnExit = false,
  target = typeof window !== "undefined" ? window : null,
} = {}) {
  const resolvedRole = roleId != null ? String(roleId) : _resolveRoleId();
  const cadence = createAxonometricCadence({ now, roleId: resolvedRole });
  /** @type {Array<() => void>} */
  const unsubs = [];

  function sub(topic, fn) {
    if (!bus || typeof bus.subscribe !== "function") return;
    unsubs.push(bus.subscribe(topic, fn));
  }

  sub("view:projection_changed", (payload) => {
    const projection = payload && payload.projection;
    cadence.record("projection_changed", {
      projection,
      roleId: (payload && payload.roleId) || resolvedRole,
    });
  });

  sub("decision:row_added", (payload) => {
    cadence.record("decision", { roleId: (payload && payload.roleId) || resolvedRole });
  });

  sub("dfma:coordination_state_updated", (payload) => {
    const status = gateStatusOf(payload);
    if (status) cadence.record("gate_changed", { status, roleId: resolvedRole });
  });

  const handle = () => cadence.summary();
  handle.summary = () => cadence.summary();
  handle.raw = () => cadence.raw();
  handle.reset = () => cadence.reset();
  handle.record = (kind, p) => cadence.record(kind, p);

  if (expose && target) target.__luxonAxoCadence = handle;

  let onExit = null;
  if (logOnExit && target && typeof target.addEventListener === "function") {
    onExit = () => {
      try {
        // eslint-disable-next-line no-console
        console.info("[luxon-axo-cadence]", JSON.stringify(cadence.summary()));
      } catch {
        /* logging is best-effort; never let it break teardown. */
      }
    };
    target.addEventListener("pagehide", onExit);
  }

  return function dispose() {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* unsubscribe handles are idempotent */
      }
    }
    if (onExit && target && typeof target.removeEventListener === "function") {
      target.removeEventListener("pagehide", onExit);
    }
    if (expose && target && target.__luxonAxoCadence === handle) {
      try {
        delete target.__luxonAxoCadence;
      } catch {
        target.__luxonAxoCadence = undefined;
      }
    }
  };
}

export default mountAxonometricCadenceProbe;
