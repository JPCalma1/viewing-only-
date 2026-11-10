/**
 * S10-2 — Curated tour script + runner.
 *
 * A tour is a sequenced walkthrough of one publish. Each step
 * narrates one beat ("look at the structural mode", "see the
 * Proposals panel", "click this BOQ row") with a small action the
 * runner asks the host adapter to perform.
 *
 * Doctrine
 * --------
 * - **Tour is data, not code.** A tour is a JSON-shaped array of
 *   ``TourStep`` objects (id, label, narration, action). Curators
 *   edit the script without touching the viewer.
 * - **Host owns the side-effects.** The runner calls into a
 *   ``HostAdapter`` shape the caller wires up — it never reaches
 *   into the DOM or xeokit directly. Means the runner is trivially
 *   testable with a stub host.
 *   `setViewMode(id)` / `flyToPreset(id)` /
 *   `openPanel(id)` / `highlight(globalId)` / `say(text)` /
 *   `wait(ms)` are the canonical actions.
 * - **Interactive coaching (opt-in).** Two further actions turn a
 *   passive demo into a guided "now you click this" walkthrough:
 *   `spotlight(target, opts)` asks the host to highlight a real
 *   on-screen control + render a narration bubble, and
 *   `awaitAction(topic, opts)` pauses the tour until the user actually
 *   does the thing (the host resolves when an event-bus topic fires, or
 *   on its own Next / Skip / timeout). Both still live in the host, so
 *   the runner stays DOM- and bus-free.
 * - **Defensive.** A throwing host action never breaks the tour;
 *   the runner records the failure on the step and moves on.
 * - **No auto-advance by default.** ``runStep`` performs one beat
 *   then returns; the caller controls timing. ``runTour`` walks
 *   the whole script with an optional per-step delay.
 *
 * Curators ship a tour JSON like::
 *
 *     [
 *       {"id":"intro","label":"Welcome","narration":"…",
 *        "action":{"kind":"say","text":"Welcome to the demo"}},
 *       {"id":"arch","label":"Architecture","narration":"…",
 *        "action":{"kind":"setViewMode","mode":"architecture"}},
 *       {"id":"struct","label":"Structure","narration":"…",
 *        "action":{"kind":"setViewMode","mode":"structure"}},
 *       …
 *     ]
 *
 * and load it from a Spaces URL or embed it in the demo manifest.
 */

const KNOWN_ACTIONS = new Set([
  "say",
  "setViewMode",
  "flyToPreset",
  "openPanel",
  "highlight",
  "wait",
  // Interactive coaching primitives (see module doctrine above).
  "spotlight",
  "awaitAction",
]);


/**
 * Validate one tour step and return either the normalised step or a
 * ``ValidationError``. Pure; safe to call on untrusted JSON.
 *
 * @param {unknown} raw
 * @returns {{ ok: true, step: object } | { ok: false, error: string }}
 */
export function validateTourStep(raw) {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "step is not an object" };
  }
  const id = String(raw.id || "").trim();
  if (!id) return { ok: false, error: "step id missing" };
  const label = String(raw.label || "").trim() || id;
  const narration = String(raw.narration || "").slice(0, 4000);
  const action = raw.action;
  if (!action || typeof action !== "object") {
    return { ok: false, error: `step ${id}: action missing` };
  }
  const kind = String(action.kind || "").trim();
  if (!KNOWN_ACTIONS.has(kind)) {
    return { ok: false, error: `step ${id}: unknown action kind "${kind}"` };
  }
  return {
    ok: true,
    step: {
      id,
      label,
      narration,
      action: { ...action, kind },
    },
  };
}

/**
 * Validate a whole tour script. Returns ``{steps, errors}``.
 * Invalid entries are skipped (collected in ``errors``) so a
 * single typo in a long script doesn't stop the runner.
 *
 * @param {unknown} raw
 * @returns {{ steps: object[], errors: string[] }}
 */
export function parseTourScript(raw) {
  if (!Array.isArray(raw)) return { steps: [], errors: ["script is not an array"] };
  const steps = [];
  const errors = [];
  for (let i = 0; i < raw.length; i++) {
    const result = validateTourStep(raw[i]);
    if (result.ok) steps.push(result.step);
    else errors.push(`index ${i}: ${result.error}`);
  }
  return { steps, errors };
}

/** Default no-op host adapter so the runner is trivially testable. */
export function makeNoopHostAdapter() {
  return {
    say: async () => {},
    setViewMode: async () => {},
    flyToPreset: async () => {},
    openPanel: async () => {},
    highlight: async () => {},
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0))),
    // Coaching primitives resolve immediately in the no-op host so a
    // coached script runs end-to-end under test without a DOM or bus.
    spotlight: async () => {},
    awaitAction: async () => {},
  };
}

/**
 * Run one tour step. Returns a record of what happened so the
 * caller can render progress / errors.
 *
 * @param {object} step  validated tour step
 * @param {object} host  HostAdapter instance
 * @returns {Promise<{ stepId: string, status: "ok"|"error"|"skipped", error?: string }>}
 */
export async function runTourStep(step, host) {
  if (!step || typeof step !== "object") {
    return { stepId: "", status: "skipped", error: "missing step" };
  }
  const action = step.action || {};
  const kind = String(action.kind || "");
  const fn = host && typeof host[kind] === "function" ? host[kind] : null;
  if (!fn) {
    return { stepId: step.id, status: "skipped", error: `host has no ${kind}()` };
  }
  try {
    if (kind === "say") {
      await fn(String(action.text || step.narration || ""), action);
    } else if (kind === "setViewMode") {
      await fn(String(action.mode || ""), action);
    } else if (kind === "flyToPreset") {
      await fn(String(action.preset || ""), action);
    } else if (kind === "openPanel") {
      await fn(String(action.panel || ""), action);
    } else if (kind === "highlight") {
      await fn(String(action.globalId || ""), action);
    } else if (kind === "wait") {
      await fn(Number(action.ms || 0), action);
    } else if (kind === "spotlight") {
      // Point at a real control. The host resolves `target` (a stable
      // selector / id) to an element and renders the highlight + bubble.
      // We fold the step's narration + label in so the host can show the
      // copy and an "n of m" header without re-reading the script.
      await fn(String(action.target || ""), {
        ...action,
        text: String(action.text || step.narration || ""),
        label: step.label,
        stepId: step.id,
      });
    } else if (kind === "awaitAction") {
      // Pause until the user acts. The host subscribes to the event-bus
      // `topic` and resolves on the first matching event — or on its own
      // Next / Skip / timeout so a stuck user is never trapped.
      await fn(String(action.topic || ""), { ...action, stepId: step.id });
    } else {
      await fn(action);
    }
    return { stepId: step.id, status: "ok" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { stepId: step.id, status: "error", error: msg };
  }
}

/**
 * Run a whole tour script. ``perStepDelayMs`` is enforced *between*
 * steps (not before the first one) so a fast script feels snappy.
 * Returns the list of step results.
 *
 * The caller can pass ``onStep`` to react to progress (e.g. render
 * a progress dot, focus the next narration block).
 *
 * @param {object[]} steps
 * @param {object} host
 * @param {{ perStepDelayMs?: number, onStep?: (result: object, step: object) => void }} [opts]
 */
export async function runTour(steps, host, opts = {}) {
  const results = [];
  const list = Array.isArray(steps) ? steps : [];
  const delay = Math.max(0, Number(opts.perStepDelayMs ?? 0));
  for (let i = 0; i < list.length; i++) {
    const step = list[i];
    const result = await runTourStep(step, host);
    results.push(result);
    if (typeof opts.onStep === "function") {
      try {
        opts.onStep(result, step);
      } catch {
        /* listener errors must not break the tour */
      }
    }
    if (delay > 0 && i < list.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return results;
}

/**
 * The default canonical tour ships in the demo bundle so any visitor
 * who opens ``?demo=1`` without a custom script gets a useful tour.
 * Curators can replace it by editing `VITE_DEMO_TOUR_JSON` at build
 * time (a JSON-encoded array) or by hosting a script at
 * ``demo/tour.json`` next to the demo manifest.
 */
export const DEFAULT_DEMO_TOUR = Object.freeze([
  Object.freeze({
    id: "intro",
    label: "Welcome",
    narration:
      "Welcome to AEP AI — a live OS for industrialized building. " +
      "Public read-only demo. Sign in to act on proposals or upload.",
    action: Object.freeze({ kind: "say", text: "Welcome to AEP AI" }),
  }),
  Object.freeze({
    id: "architecture",
    label: "Architecture mode",
    narration:
      "Architecture mode shows everything — finishes, FF&E, structural, MEP. " +
      "Use the View dropdown above the canvas to swap modes.",
    action: Object.freeze({ kind: "setViewMode", mode: "architecture" }),
  }),
  Object.freeze({
    id: "fit",
    label: "Fit the scene",
    narration: "Centre the camera on the whole bid.",
    action: Object.freeze({ kind: "flyToPreset", preset: "fit" }),
  }),
  Object.freeze({
    id: "structure",
    label: "Structure mode",
    narration:
      "Structure mode hides finishes and FF&E, highlighting the load-bearing " +
      "skeleton — beams, columns, slabs — in blue.",
    action: Object.freeze({ kind: "setViewMode", mode: "structure" }),
  }),
  Object.freeze({
    id: "manufacturing",
    label: "Manufacturing mode",
    narration:
      "Manufacturing mode highlights L2 panellized off-site components in green. " +
      "Colours come straight from build_layers.csv.",
    action: Object.freeze({ kind: "setViewMode", mode: "manufacturing" }),
  }),
  Object.freeze({
    id: "installation",
    label: "Installation mode",
    narration:
      "Installation mode shows base build, finishes, and MEPF routing pins — " +
      "where on-site sequencing happens.",
    action: Object.freeze({ kind: "setViewMode", mode: "installation" }),
  }),
  Object.freeze({
    id: "vendor_links",
    label: "Vendor Links",
    narration:
      "Decide is Decision Space — Accept / Reject what holds the bid, one reason. Vendor Links after types exist. " +
      "Leftover Governance is Chat-only — not the reviewer home.",
    action: Object.freeze({ kind: "openPanel", panel: "vendor_links" }),
  }),
  Object.freeze({
    id: "outro",
    label: "That's the tour",
    narration:
      "Behind the viewer: a deterministic fabrication backbone — STEP / IFC " +
      "cornerstone, audit JSONL on every decision, manifest URLs from publish-runner. " +
      "The viewer is the live OS shell on top.",
    action: Object.freeze({ kind: "say", text: "End of tour" }),
  }),
]);
