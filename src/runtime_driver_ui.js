/**
 * Driver-seat UX (RL-3) — the recursive runtime loop made steerable.
 *
 * The human sits in the runtime driver's seat: the surface shows the current
 * objective and the single recommended next step (with the objective axis it
 * moves and the gate it crosses), and offers **Accept / Skip**. Steering a step
 * appends it to the session's completed set and re-fetches — that exclusion is
 * the recursion, so the *next* step appears immediately. No re-publish, no GPU.
 *
 * Doctrine (mirrors `runtime_objective_widget.js`):
 *   • render is PURE (view model → DOM, no fetch/bus);
 *   • the mount is the only impure part (holds the completed-set, re-fetches);
 *   • FAIL-OPEN — a null / clean state renders a quiet "loop clean" line.
 */
import { acceptReconstructionDecision } from "./reconstruction_decision_accept.js";
import { fetchNextStep } from "./runtime_loop_client.js";
import { makeButton } from "./ui/buttons.js";

const SEVERITY_COLOUR = Object.freeze({
  act: "var(--lux-act, #e95c5c)",
  warn: "var(--lux-check, #f0a14b)",
  info: "var(--lux-text-muted, #9aa1ad)",
});

const BAND_COLOUR = Object.freeze({
  pass: "var(--lux-go, #5ec06d)",
  warning: "var(--lux-check, #f0a14b)",
  fail: "var(--lux-act, #e95c5c)",
  na: "var(--lux-text-muted, #9aa1ad)",
});

/**
 * Pure: normalise a `loop_state_to_dict` payload into a render-ready view model.
 * Tolerant of a null / partial state (fail-open to a clean loop).
 * @param {object|null} state
 * @returns {object}
 */
export function driverViewModel(state) {
  const s = state && typeof state === "object" ? state : {};
  const obj = s.objective && typeof s.objective === "object" ? s.objective : {};
  const ns = s.next_step && typeof s.next_step === "object" ? s.next_step : null;
  const queued = Array.isArray(s.queued) ? s.queued : [];
  const pct = Number(obj.percent);
  return {
    depth: Number(s.depth) || 0,
    objectivePercent: Number.isFinite(pct) ? pct : null,
    band: String(obj.band || "na").toLowerCase(),
    clean: !!s.clean || !ns,
    checkpointDue: !!s.checkpoint_due,
    note: String(s.note || ""),
    queuedCount: queued.length,
    next: ns
      ? {
          id: String(ns.id || ""),
          title: String(ns.title || ""),
          detail: String(ns.detail || ""),
          axisLabel: ns.axis_label ? String(ns.axis_label) : "",
          severity: String(ns.severity || "info").toLowerCase(),
          stage: String(ns.stage || ""),
        }
      : null,
  };
}

/**
 * Pure: the recursion step — append a steered step id to the completed set
 * (dedup, string-normalised). A blank id is a no-op.
 * @param {string[]} completedStepIds
 * @param {string} steppedId
 * @returns {string[]} a new array
 */
export function advanceCompleted(completedStepIds, steppedId) {
  const base = Array.isArray(completedStepIds) ? completedStepIds.map(String) : [];
  const id = String(steppedId || "").trim();
  if (!id || base.includes(id)) return base.slice();
  return [...base, id];
}

function _pill(text, colour) {
  const el = document.createElement("span");
  el.textContent = text;
  el.setAttribute(
    "style",
    [
      "display:inline-flex",
      "align-items:center",
      "gap:5px",
      "padding:1px 7px",
      "border-radius:999px",
      `border:1px solid ${colour}`,
      `color:${colour}`,
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "font-weight:600",
      "white-space:nowrap",
    ].join(";"),
  );
  return el;
}

/**
 * Pure: render the driver seat from a view model. Accept/Skip call the matching
 * handler with the step id. A clean loop renders a quiet status line.
 * @param {object} vm                       `driverViewModel` output
 * @param {{onAccept?:Function, onSkip?:Function}} [handlers]
 * @returns {HTMLElement}
 */
export function renderDriverSeat(vm, handlers = {}) {
  const root = document.createElement("div");
  root.className = "lux-driver-seat";
  root.dataset.clean = vm && vm.clean ? "1" : "0";
  root.setAttribute("style", "display:flex;flex-direction:column;gap:8px;font-size:var(--lux-fs-sm, 0.875rem)");

  // Objective header line.
  const head = document.createElement("div");
  head.setAttribute("style", "display:flex;align-items:center;gap:8px");
  const band = vm ? vm.band : "na";
  const objColour = BAND_COLOUR[band] || BAND_COLOUR.na;
  const objText = vm && vm.objectivePercent != null ? `Objective ${Math.round(vm.objectivePercent)}%` : "Objective —";
  head.appendChild(_pill(objText, objColour));
  if (vm && vm.depth > 0) {
    const d = document.createElement("span");
    d.textContent = `${vm.depth} steered`;
    d.setAttribute("style", "color:var(--lux-text-muted,#9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    head.appendChild(d);
  }
  root.appendChild(head);

  if (!vm || vm.clean || !vm.next) {
    const clean = document.createElement("div");
    clean.dataset.role = "clean";
    clean.textContent = vm && vm.note ? vm.note : "Loop clean — nothing to act on.";
    clean.setAttribute("style", "color:var(--lux-text-muted,#9aa1ad)");
    root.appendChild(clean);
    return root;
  }

  // The recommended next step card.
  const card = document.createElement("div");
  card.dataset.role = "next-step";
  card.dataset.stepId = vm.next.id;
  const sevColour = SEVERITY_COLOUR[vm.next.severity] || SEVERITY_COLOUR.info;
  card.setAttribute(
    "style",
    [
      "display:flex",
      "flex-direction:column",
      "gap:6px",
      "padding:10px",
      "border-radius:8px",
      `border:1px solid ${sevColour}`,
      "background:var(--lux-surface, rgba(255,255,255,0.03))",
    ].join(";"),
  );

  const titleRow = document.createElement("div");
  titleRow.setAttribute("style", "display:flex;align-items:center;gap:8px;flex-wrap:wrap");
  const title = document.createElement("strong");
  title.textContent = vm.next.title || "Next step";
  title.setAttribute("style", `color:${sevColour}`);
  titleRow.appendChild(title);
  if (vm.next.axisLabel) titleRow.appendChild(_pill(vm.next.axisLabel, "var(--lux-move, #6aa0ff)"));
  card.appendChild(titleRow);

  if (vm.next.detail) {
    const detail = document.createElement("div");
    detail.textContent = vm.next.detail;
    detail.setAttribute("style", "color:var(--lux-text, #d7dae0)");
    card.appendChild(detail);
  }

  const actions = document.createElement("div");
  actions.setAttribute("style", "display:flex;align-items:center;gap:8px;margin-top:2px");
  const acceptBtn = makeButton({
    label: "Accept",
    variant: "go",
    ariaLabel: `Accept: ${vm.next.title}`,
    onClick: () => handlers.onAccept && handlers.onAccept(vm.next.id),
  });
  if (acceptBtn) {
    acceptBtn.dataset.role = "accept";
    actions.appendChild(acceptBtn);
  }
  const skipBtn = makeButton({
    label: "Skip",
    variant: "secondary",
    ariaLabel: `Skip: ${vm.next.title}`,
    onClick: () => handlers.onSkip && handlers.onSkip(vm.next.id),
  });
  if (skipBtn) {
    skipBtn.dataset.role = "skip";
    actions.appendChild(skipBtn);
  }
  if (vm.queuedCount > 0) {
    const q = document.createElement("span");
    q.textContent = `+${vm.queuedCount} queued`;
    q.setAttribute("style", "color:var(--lux-text-muted,#9aa1ad);font-size:var(--lux-fs-xs, 0.8rem)");
    actions.appendChild(q);
  }
  card.appendChild(actions);
  root.appendChild(card);

  if (vm.note) {
    const note = document.createElement("div");
    note.dataset.role = "note";
    note.textContent = vm.note;
    note.setAttribute(
      "style",
      `color:${vm.checkpointDue ? "var(--lux-check,#f0a14b)" : "var(--lux-text-muted,#9aa1ad)"};font-size:var(--lux-fs-xs, 0.8rem)`,
    );
    root.appendChild(note);
  }
  return root;
}

/**
 * Mount the driver seat into `host` and keep it live: fetch the loop state,
 * render it, and on Accept/Skip advance the completed set and re-fetch — the
 * recursion). Returns a dispose function.
 *
 * @param {HTMLElement} host
 * @param {object} [opts]
 * @param {(completed:string[]) => Promise<object|null>} [opts.loadState]
 *   Injectable loader (tests); defaults to `fetchNextStep` over the client opts.
 * @param {string[]} [opts.completedStepIds]  Initial completed set.
 * @param {(vm:object) => void} [opts.onChange]
 * @returns {() => void} dispose
 */
export function mountDriverSeat(host, opts = {}) {
  if (typeof HTMLElement === "undefined" || !(host instanceof HTMLElement)) return () => {};
  const loadState =
    typeof opts.loadState === "function"
      ? opts.loadState
      : (completed) => fetchNextStep({ ...opts, completedStepIds: completed });
  let completed = Array.isArray(opts.completedStepIds) ? opts.completedStepIds.map(String) : [];
  let disposed = false;
  let lastState = null;

  let busy = false;
  // Steer = the recursion: append the step, re-fetch. Re-entrant clicks are
  // guarded (`busy`) and the on-screen buttons are disabled while the next turn
  // is in flight, so a double-click can't double-advance the loop.
  const steer = (id) => {
    if (busy || disposed) return;
    busy = true;
    try {
      host.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
      });
    } catch {
      /* disabling is the visual nicety; `busy` is the real guard */
    }
    completed = advanceCompleted(completed, id);
    void refresh();
  };
  const accept = (id) => {
    const step = lastState && lastState.next_step;
    const recon =
      step &&
      step.id === id &&
      step.accept &&
      step.accept.via === "decision_space_transition";
    if (!recon || typeof opts.gatewayFetch !== "function" || !opts.prefix) {
      steer(id);
      return;
    }
    if (busy || disposed) return;
    if (step.accept.auto_approve || String(step.value || "").trim()) return;
    busy = true;
    try {
      host.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
      });
    } catch {
      /* visual only */
    }
    const human = typeof opts.humanValue === "function" ? opts.humanValue() : opts.humanValue;
    void acceptReconstructionDecision(opts.gatewayFetch, opts.prefix, step, human || "")
      .then((result) => {
        if (disposed) return;
        if (!result || !result.ok || (result.entry && result.entry.state === "committed")) {
          busy = false;
          try {
            host.querySelectorAll("button").forEach((b) => {
              b.disabled = false;
            });
          } catch {
            /* visual only */
          }
          return;
        }
        completed = advanceCompleted(completed, id);
        void refresh();
      })
      .catch(() => {
        if (disposed) return;
        busy = false;
        try {
          host.querySelectorAll("button").forEach((b) => {
            b.disabled = false;
          });
        } catch {
          /* visual only */
        }
      });
  };
  const handlers = { onAccept: accept, onSkip: steer };

  async function refresh() {
    let state = null;
    try {
      state = await loadState(completed);
    } catch {
      state = null;
    }
    if (disposed) return;
    lastState = state;
    busy = false;
    // A null state means the loop is *unavailable* (endpoint disabled / fetch
    // failed) -- hide the seat entirely rather than render a misleading "clean"
    // line. A genuine clean loop returns a state object with `clean: true`.
    if (state == null) {
      try {
        host.replaceChildren();
        host.style.display = "none";
      } catch {
        /* idempotent */
      }
      if (typeof opts.onChange === "function") {
        try {
          opts.onChange(null);
        } catch {
          /* listener faults are not ours */
        }
      }
      return;
    }
    try {
      host.style.display = "";
    } catch {
      /* idempotent */
    }
    const vm = driverViewModel(state);
    try {
      host.replaceChildren(renderDriverSeat(vm, handlers));
    } catch {
      /* a render fault must not kill the loop */
    }
    if (typeof opts.onChange === "function") {
      try {
        opts.onChange(vm);
      } catch {
        /* listener faults are not ours */
      }
    }
  }

  void refresh();
  return () => {
    disposed = true;
    try {
      host.replaceChildren();
    } catch {
      /* idempotent */
    }
  };
}
