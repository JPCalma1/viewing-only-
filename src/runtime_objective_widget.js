/**
 * Runtime-objective widget — the always-visible face of CER-P0/P2.
 *
 * A compact header pill that shows the live fused objective: a headline score
 * with a band colour, a per-axis breakdown + reuse KPI in its tooltip, and the
 * single next direction to raise it. It is a *pure consumer* of the
 * `runtimeObjective` nanostores atom (`state/stores.js`), which is fed by the
 * identity header's per-bid readiness fetch, the gateway's
 * `runtime_objective_changed` SSE push, and the chat envelope's compute — so
 * the pill moves the moment any of those updates, no reload required.
 *
 * Doctrine: render is PURE (objective → DOM, no fetch/bus); the mount only
 * subscribes + swaps the node. Fail-open — a missing/garbage objective renders
 * a hidden placeholder rather than a broken pill.
 *
 * CER-2 tail — the pill is also *alive*: when an in-session edit fires the
 * `runtime_pulse`, the tooltip says "re-scoring after your edit…" and the dot
 * pulses; once it settles it counts up "Live · 12s" on a slow ticker so the
 * freshness stays honest while the pointer hovers.
 */
import { tr } from "./i18n.js";
import { pulseFreshness } from "./runtime_pulse.js";
import { plainBand, plainGateToken } from "./runtime_plain_labels.js";
import { formatDecimal } from "./format.js";
import * as eventBus from "./event_bus.js";

const BAND_COLOUR = Object.freeze({
  pass: "var(--lux-go, #5ec06d)",
  warning: "var(--lux-check, #f0a14b)",
  fail: "var(--lux-act, #e95c5c)",
  na: "var(--lux-text-muted, #9aa1ad)",
});

const AXIS_SHORT = Object.freeze({
  design_fit: "Design",
  manufacturability: "Mfg",
  procurement_price: "Proc",
  scope: "Scope",
});

function _pct(v) {
  const n = Number(v);
  return Number.isFinite(n) ? `${Math.round(n)}%` : "—";
}

/**
 * One-line "what to do next" derived from the objective's worst driver
 * (`topDeltas[0]`). Empty when the objective is clean.
 * @param {object} obj runtime_objective_json shape
 * @returns {string}
 */
export function topDirectionLabel(obj) {
  const deltas = obj && Array.isArray(obj.topDeltas) ? obj.topDeltas : [];
  const d = deltas[0];
  if (!d || typeof d !== "object") return "";
  const axis = AXIS_SHORT[String(d.axis || "")] || String(d.axis || "axis");
  const gate = plainGateToken(d.gate);
  const verb = String(d.status || "").toLowerCase() === "fail" ? "Fix" : "Raise";
  return gate ? `${verb} ${axis}: ${gate}` : `${verb} ${axis}`;
}

/**
 * Multi-line tooltip: headline, per-axis breakdown, reuse KPI, next direction.
 * @param {object} obj
 * @returns {string}
 */
export function objectiveTooltip(obj) {
  const band = String(obj.band || "na").toLowerCase();
  const bandWord = plainBand(band);
  const lines = [
    `Runtime objective ${_pct(obj.scorePercent)} — ${bandWord} (${band})`,
  ];
  const axes = Array.isArray(obj.axes) ? obj.axes : [];
  const axisBits = axes.map((a) => {
    const short = AXIS_SHORT[String(a.axis || "")] || String(a.label || a.axis || "");
    if (a && a.available) return `${short} ${_pct(a.scorePercent)}`;
    return `${short} — (no data yet)`;
  });
  if (axisBits.length) lines.push(axisBits.join(" · "));
  const kpi = obj.headlineKpi && typeof obj.headlineKpi === "object" ? obj.headlineKpi : null;
  if (kpi && kpi.value != null) {
    const tgt = kpi.target != null ? `/${formatDecimal(kpi.target, 1)}` : "";
    lines.push(`Reuse ${formatDecimal(kpi.value, 2)}${tgt} (${String(kpi.status || "na")})`);
  }
  const top = topDirectionLabel(obj);
  if (top) lines.push(`Next: ${top}`);
  return lines.join("\n");
}

/**
 * The "alive" freshness line for the tooltip, derived from the runtime pulse.
 * Empty when idle (no edit this session). Words go through `tr`; the relative
 * age token ("12s") is locale-neutral.
 * @param {object|null} pulse  `pulseState` value from runtime_pulse.js
 * @param {number} [now]       injectable clock
 * @returns {string}
 */
export function freshnessLine(pulse, now = Date.now()) {
  const f = pulseFreshness(pulse, now);
  if (f.state === "rescoring") return tr("Re-scoring after your edit…");
  if (f.state === "live") {
    return f.age && f.age !== "now"
      ? `${tr("Live")} · ${f.age}`
      : `${tr("Live")} · ${tr("just now")}`;
  }
  return "";
}

/**
 * Pure: render the objective as a header pill element. A null / score-less
 * objective yields a hidden placeholder span (so the header stays quiet until
 * an objective exists).
 * @param {object|null} objective runtime_objective_json shape
 * @param {{ freshness?: string, rescoring?: boolean }} [opts]
 *   `freshness` is appended to the tooltip; `rescoring` pulses the dot.
 * @returns {HTMLElement}
 */
export function renderObjectiveBadge(objective, opts = {}) {
  const span = document.createElement("span");
  span.setAttribute("class", "luxon-pill id-header-objective");
  span.setAttribute("data-id-header", "");
  const obj = objective && typeof objective === "object" ? objective : null;
  const scorePercent = obj ? Number(obj.scorePercent) : NaN;
  if (!obj || !Number.isFinite(scorePercent)) {
    span.dataset.empty = "1";
    span.style.display = "none";
    return span;
  }
  const band = String(obj.band || "na").toLowerCase();
  const colour = BAND_COLOUR[band] || BAND_COLOUR.na;
  span.dataset.empty = "0";
  span.dataset.scorePercent = String(Math.round(scorePercent));
  span.dataset.band = band;
  const top = topDirectionLabel(obj);
  if (top) span.dataset.top = top;
  // Autocomplete: when a driver exists, the pill is the suggested completion.
  const clickable = Boolean(top);
  span.setAttribute("role", clickable ? "button" : "status");
  if (clickable) {
    span.tabIndex = 0;
    span.dataset.objectiveClickable = "1";
    span.style.cursor = "pointer";
  }
  span.setAttribute(
    "aria-label",
    clickable
      ? `Suggested next: ${top}. Runtime objective ${Math.round(scorePercent)} percent. Open Decision Space.`
      : `Runtime objective ${Math.round(scorePercent)} percent, ${plainBand(band)}`,
  );
  span.setAttribute(
    "style",
    [
      "display:inline-flex",
      "align-items:center",
      "gap:5px",
      "padding:2px 8px",
      "border-radius:999px",
      `border:1px solid ${colour}`,
      "font-size:var(--lux-fs-xs, 0.8rem)",
      "font-weight:600",
      "white-space:nowrap",
      clickable ? "cursor:pointer" : "",
    ]
      .filter(Boolean)
      .join(";"),
  );
  if (clickable) {
    const openDecision = () => {
      try {
        eventBus.publish?.("request:open_panel", {
          id: "decision_space",
          source: "objective_autocomplete",
        });
      } catch {
        /* pathway is best-effort */
      }
    };
    span.addEventListener("click", openDecision);
    span.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openDecision();
      }
    });
  }
  const rescoring = !!opts.rescoring;
  span.dataset.rescoring = rescoring ? "1" : "0";
  const dot = document.createElement("span");
  const dotStyle = [
    "width:7px",
    "height:7px",
    "border-radius:50%",
    `background:${colour}`,
    "flex:0 0 auto",
  ];
  // The keyframes are injected once by mountObjectiveWidget; referencing a
  // missing name (e.g. in a bare render unit test) is a harmless no-op.
  if (rescoring) dotStyle.push("animation:lux-obj-pulse 1.1s ease-in-out infinite");
  dot.setAttribute("style", dotStyle.join(";"));
  span.appendChild(dot);
  const label = document.createElement("span");
  label.textContent = `Obj ${Math.round(scorePercent)}%`;
  label.setAttribute("style", `color:${colour};font-family:ui-monospace,monospace`);
  span.appendChild(label);
  // Always-active chrome: surface the top direction on the pill itself, not
  // only in the tooltip (truncated so the header stays compact).
  if (top) {
    const dir = document.createElement("span");
    dir.className = "id-header-objective-next";
    dir.dataset.objectiveNext = "1";
    const clipped = top.length > 24 ? `${top.slice(0, 23)}…` : top;
    dir.textContent = `· ${tr("Suggested")}: ${clipped}`;
    dir.setAttribute(
      "style",
      `color:${colour};font-weight:500;max-width:16rem;overflow:hidden;text-overflow:ellipsis`,
    );
    span.appendChild(dir);
  }
  const freshness = typeof opts.freshness === "string" ? opts.freshness.trim() : "";
  // Visible freshness token (not tooltip-only) so the header feels like a live signal.
  if (rescoring || freshness) {
    const liveTok = document.createElement("span");
    liveTok.className = "id-header-objective-fresh";
    liveTok.dataset.objectiveFresh = "1";
    liveTok.textContent = rescoring
      ? tr("Re-scoring…")
      : freshness.startsWith(tr("Live"))
        ? freshness
        : tr("Live");
    liveTok.setAttribute(
      "style",
      "color:#9aa1ad;font-weight:500;font-size:var(--lux-fs-2xs, 10px);margin-left:2px",
    );
    span.appendChild(liveTok);
  }
  const tipBase = objectiveTooltip(obj);
  const tipClick = clickable
    ? tr("Click to open Decision Space (suggested next).")
    : "";
  span.title = [tipBase, tipClick, freshness].filter(Boolean).join("\n");
  return span;
}

/** Inject the dot-pulse keyframes once (idempotent; the impure shell's job). */
function ensureObjectivePulseStyle() {
  try {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("lux-obj-pulse-style")) return;
    const style = document.createElement("style");
    style.id = "lux-obj-pulse-style";
    style.textContent =
      "@keyframes lux-obj-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(1.4)}}";
    document.head.appendChild(style);
  } catch {
    /* a missing stylesheet only costs the animation, not the pill */
  }
}

/**
 * Subscribe a host element to the live objective store and keep a single pill
 * rendered inside it. When a `pulseStore` is supplied the tooltip becomes alive
 * — it reflects the in-session re-scoring state and counts the freshness up on
 * a slow ticker. Returns a dispose function.
 *
 * @param {HTMLElement} host             Container the pill lives in.
 * @param {{ get?: Function, subscribe: Function }} store  The `runtimeObjective` atom.
 * @param {Object} [opts]
 * @param {{ get?: Function, subscribe: Function }} [opts.pulseStore]  `pulseState`.
 * @param {number}   [opts.tickMs]       Refresh the relative clock (default 5000).
 * @param {() => number} [opts.now]      Injectable clock (tests).
 * @returns {() => void} dispose
 */
export function mountObjectiveWidget(host, store, opts = {}) {
  if (!(host instanceof HTMLElement) || !store || typeof store.subscribe !== "function") {
    return () => {};
  }
  ensureObjectivePulseStyle();
  const pulseStore =
    opts.pulseStore && typeof opts.pulseStore.subscribe === "function" ? opts.pulseStore : null;
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  let lastObjective = typeof store.get === "function" ? store.get() : null;

  const render = () => {
    try {
      const pulse = pulseStore && typeof pulseStore.get === "function" ? pulseStore.get() : null;
      const f = pulse ? pulseFreshness(pulse, now()) : { state: "idle", age: "" };
      host.replaceChildren(
        renderObjectiveBadge(lastObjective, {
          freshness: pulse ? freshnessLine(pulse, now()) : "",
          rescoring: f.state === "rescoring",
        }),
      );
    } catch {
      /* render fault must not break the store subscription */
    }
  };

  // nanostores `subscribe` invokes the listener immediately with the current
  // value, so the initial paint is covered without a separate get().
  const unsubObj = store.subscribe((v) => {
    lastObjective = v;
    render();
  });
  let unsubPulse = () => {};
  let ticker = null;
  if (pulseStore) {
    unsubPulse = pulseStore.subscribe(() => render());
    // Keep the "Live · Ns" clock honest while the pill sits on screen.
    const tickMs = Number.isFinite(Number(opts.tickMs)) ? Number(opts.tickMs) : 5000;
    if (tickMs > 0 && typeof setInterval === "function") ticker = setInterval(render, tickMs);
  }

  return () => {
    try {
      unsubObj();
    } catch {
      /* idempotent */
    }
    try {
      unsubPulse();
    } catch {
      /* idempotent */
    }
    if (ticker != null && typeof clearInterval === "function") {
      try {
        clearInterval(ticker);
      } catch {
        /* idempotent */
      }
    }
    try {
      host.replaceChildren();
    } catch {
      /* ignore */
    }
  };
}
