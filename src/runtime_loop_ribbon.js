/**
 * Runtime loop ribbon — the Tools box, made obvious (step 3 of the tool layer).
 *
 * Renders the server's tool catalog (`GET /v1/runtime/tools`) as a live strip of
 * **beats**, one per engine function, grouped + coloured by category so the loop
 * reads at a glance: read · generate · align · derive · score. It is the visible
 * proof that OpenClaw's own functions ARE the loop's tools — and the live signal
 * that it is *working*:
 *
 *   • a category **colour language** (each beat carries its category's hue/glyph);
 *   • an **engine status** that says when OpenClaw is *working* / *generating*,
 *     with the active category beat pulsing in its colour;
 *   • a **gate** on gated beats — a tool that proposes an artifact returns a
 *     PREVIEW (`pending_accept`) the human Accepts here; it never auto-commits.
 *
 * Doctrine (mirrors `runtime_driver_ui.js`): render is PURE (view model → DOM, no
 * fetch/bus); the mount is the only impure part; FAIL-OPEN — no catalog (flag
 * off / fetch fail) hides the ribbon entirely. Plain strings (no tr()) to match
 * the decision-space panel + reference-scene face.
 */
import { tr } from "./i18n.js";
import { makeButton } from "./ui/buttons.js";
import {
  readLiveCadenceState,
  axoCadenceRibbonLine,
} from "./coach/axonometric_cadence_guidance.js";
import { PHASE_DEFS, inferCurrentPhase, renderPhaseBar } from "./runtime_loop_phases.js";
import { explainLoopGate } from "./decision_explain.js";
import { connectPathwayButton } from "./pathway_button.js";
import { nextActionPlan } from "./state/stores.js";
import { buildPathAhead, pathAheadLine } from "./visible_climb.js";

export { PHASE_DEFS };

// The colour language. Each category gets a distinct hue (lux token + fallback)
// and a glyph, so a glance reads the loop. Order = the loop's natural sweep.
export const RIBBON_THEME = Object.freeze({
  read: { color: "var(--lux-move, #6aa0ff)", glyph: "◎", label: "read" },
  generate: { color: "var(--lux-gen, #b98cff)", glyph: "✦", label: "generate" },
  align: { color: "var(--lux-check, #f0a14b)", glyph: "⊞", label: "align" },
  derive: { color: "var(--lux-teal, #46c7b8)", glyph: "∑", label: "derive" },
  score: { color: "var(--lux-go, #5ec06d)", glyph: "◈", label: "score" },
});
const _CATEGORY_ORDER = ["read", "generate", "align", "derive", "score"];
const _MUTED = "var(--lux-text-muted, #9aa1ad)";

/** Pure: category → theme (falls back to a muted read-like theme). */
export function categoryTheme(category) {
  return RIBBON_THEME[String(category || "").toLowerCase()] || { color: _MUTED, glyph: "·", label: String(category || "tool") };
}

/**
 * The ribbon's not-available state. Rendered (not hidden) when the tool catalog
 * is empty or its fetch failed, so the runtime loop is never an invisible blank
 * inside Decision Space — the user always gets a legible, actionable line.
 *
 * @returns {HTMLElement}
 */
export function renderRibbonUnavailable() {
  const box = document.createElement("div");
  box.className = "lux-loop-ribbon lux-loop-ribbon-empty";
  box.setAttribute("data-role", "ribbon-unavailable");
  box.style.cssText =
    "padding:8px 10px;border:1px dashed var(--lux-border,#2c2f36);border-radius:8px;" +
    "color:" + _MUTED + ";font-size:var(--lux-fs-xs, 0.8rem);line-height:1.35;";
  box.textContent =
    "Runtime loop unavailable here — you're not connected to a gateway with the " +
    "tool runtime, or it's switched off in this environment. Reconnect via " +
    "Chat \u2192 Settings, or ask your administrator.";
  // The blocker names its fix — it also carries the click (DoD §4).
  try {
    box.appendChild(connectPathwayButton({ primary: false }));
  } catch {
    /* pathway is best-effort; the line still names the fix */
  }
  return box;
}

/**
 * Pure: normalise a tool catalog (`{ tools:[{name,category,gated,...}] }` or a
 * bare array) into a render-ready view model — beats sorted into the loop's
 * category sweep, each carrying its theme + a human label.
 * @param {object|Array|null} catalog
 * @returns {{ beats: object[], toolCount: number, categories: string[] }}
 */
export function ribbonViewModel(catalog) {
  const list = Array.isArray(catalog) ? catalog : Array.isArray(catalog && catalog.tools) ? catalog.tools : [];
  const beats = list
    .filter((t) => t && t.name)
    .map((t) => {
      const category = String(t.category || "read").toLowerCase();
      const theme = categoryTheme(category);
      return {
        name: String(t.name),
        category,
        gated: !!t.gated,
        glyph: theme.glyph,
        color: theme.color,
        label: String(t.name).replace(/_/g, " "),
      };
    })
    .sort((a, b) => {
      const d = _CATEGORY_ORDER.indexOf(a.category) - _CATEGORY_ORDER.indexOf(b.category);
      return d !== 0 ? d : a.name.localeCompare(b.name);
    });
  const categories = [...new Set(beats.map((b) => b.category))];
  return { beats, toolCount: beats.length, categories };
}

/**
 * Pure: the engine status line from the current activity. This is the "OpenClaw
 * is working / generating" signal. De-emphasize backend nomenclature; when an operator
 * is in a panel that consumes runtime output (EA, Governance), use the panel's context
 * instead of the engine's internal category name. Panel-aware: when `inPanel` is set,
 * "generating" maps to domain language ("Proposal is generating" in EA/Governance).
 * @param {{state?:string, tool?:string, toolCount?:number, note?:string, inPanel?:string}} activity
 * @returns {{ text: string, color: string, busy: boolean }}
 */
export function engineStatusText(activity) {
  const a = activity && typeof activity === "object" ? activity : {};
  const state = String(a.state || "idle").toLowerCase();
  const inPanel = String(a.inPanel || "").toLowerCase();
  const tool = String(a.tool || "").replace(/_/g, " ");
  // Panel-aware: when in EA/Governance consuming runtime output, mirror the step to domain language.
  if (inPanel === "ea" || inPanel === "governance") {
    if (state === "generating") {
      return { text: a.note || "Proposal is generating…", color: RIBBON_THEME.generate.color, busy: true };
    }
    if (state === "working") {
      return { text: a.note || "Engine is working…", color: RIBBON_THEME.read.color, busy: true };
    }
    if (state === "done") {
      return { text: a.note || "Loop pass complete.", color: RIBBON_THEME.score.color, busy: false };
    }
    if (state === "error") {
      return { text: a.note || "A tool was unavailable.", color: "var(--lux-act, #e95c5c)", busy: false };
    }
  }
  // Generic: drop "OpenClaw is" when we're in panel mode so the status reads as YOUR task, not the backend's.
  if (state === "generating") {
    return { text: `Generating${tool ? ` · ${tool}` : ""}…`, color: RIBBON_THEME.generate.color, busy: true };
  }
  if (state === "working") {
    return { text: `Working${tool ? ` · ${tool}` : ""}…`, color: RIBBON_THEME.read.color, busy: true };
  }
  if (state === "done") {
    return { text: a.note || "Loop pass complete.", color: RIBBON_THEME.score.color, busy: false };
  }
  if (state === "error") {
    return { text: a.note || "A tool was unavailable.", color: "var(--lux-act, #e95c5c)", busy: false };
  }
  const n = Number(a.toolCount) || 0;
  return { text: n ? `Idle · ${n} tools ready` : "Idle", color: _MUTED, busy: false };
}

function _beatStyle(beat, { active, busyState }) {
  const on = active && busyState;
  const generating = on && busyState === "generating";
  // The colour language is always on: at rest each beat carries its category hue
  // (tinted border + faint fill + coloured glyph) so the loop reads as a coloured
  // sweep; active beats intensify the fill + full-colour text + pulse.
  const tintPct = active ? (generating ? 24 : 14) : 7;
  const borderPct = active ? 100 : 42;
  return [
    "display:inline-flex",
    "align-items:center",
    "gap:5px",
    "padding:3px 9px",
    "border-radius:999px",
    `border:1px solid color-mix(in srgb, ${beat.color} ${borderPct}%, var(--lux-border, #2a2f3a))`,
    `color:${active ? beat.color : "var(--lux-text-2, #b9c1cc)"}`,
    `background:color-mix(in srgb, ${beat.color} ${tintPct}%, transparent)`,
    "font-size:var(--lux-fs-xs, 0.8rem)",
    "font-weight:600",
    "white-space:nowrap",
    on ? "animation:lux-ribbon-pulse 1.1s ease-in-out infinite" : "",
  ]
    .filter(Boolean)
    .join(";");
}

// Inject the pulse keyframes once (idempotent) — the only stylesheet the ribbon
// needs; everything else is token-driven inline style.
function _ensureKeyframes() {
  if (typeof document === "undefined") return;
  if (document.getElementById("lux-ribbon-kf")) return;
  const style = document.createElement("style");
  style.id = "lux-ribbon-kf";
  style.textContent = "@keyframes lux-ribbon-pulse{0%,100%{opacity:1}50%{opacity:.45}}";
  try {
    document.head.appendChild(style);
  } catch {
    /* head may be absent in some test envs; the pulse is a nicety */
  }
}

/**
 * Pure: render the ribbon from a view model + the current activity. A pending
 * gated preview renders an Accept/Dismiss tray below the strip.
 * @param {object} vm  `ribbonViewModel` output
 * @param {{activity?:object, pending?:object, onRunPass?:Function, onAccept?:Function, onDismiss?:Function}} [o]
 * @returns {HTMLElement}
 */
export function renderLoopRibbon(vm, o = {}) {
  _ensureKeyframes();
  const activity = o.activity || { state: "idle", toolCount: vm ? vm.toolCount : 0 };
  const status = engineStatusText({ ...activity, toolCount: vm ? vm.toolCount : 0 });
  let activeCategory = String((activity && activity.category) || categoryForTool(vm, activity && activity.tool) || "").toLowerCase();
  // While the loop is paused at a gate, keep that category lit on the strip.
  if (!activeCategory && o.session && o.session.pending) {
    activeCategory = String(o.session.pending.category || "").toLowerCase();
  }

  const root = document.createElement("div");
  root.className = "lux-loop-ribbon";
  root.dataset.busy = status.busy ? "1" : "0";
  root.setAttribute("style", "display:flex;flex-direction:column;gap:8px;font-size:var(--lux-fs-sm, 0.875rem)");

  // Header: title · engine status dot + text · (Run a loop pass).
  const head = document.createElement("div");
  head.setAttribute("style", "display:flex;align-items:center;gap:8px;flex-wrap:wrap");
  const title = document.createElement("strong");
  title.textContent = "Runtime loop";
  head.appendChild(title);

  const dot = document.createElement("span");
  dot.dataset.role = "engine-dot";
  dot.setAttribute(
    "style",
    `width:8px;height:8px;border-radius:50%;background:${status.color};` +
      (status.busy ? "animation:lux-ribbon-pulse 1.1s ease-in-out infinite" : ""),
  );
  head.appendChild(dot);
  const statusText = document.createElement("span");
  statusText.dataset.role = "engine-status";
  statusText.textContent = status.text;
  statusText.setAttribute("style", `color:${status.color};font-size:var(--lux-fs-xs, 0.8rem)`);
  head.appendChild(statusText);

  const controls = document.createElement("div");
  controls.setAttribute("style", "display:flex;align-items:center;gap:6px;margin-left:auto");
  // Supervised-autonomous controls: Run loop (the agent walks the pipeline on its
  // own) + Stop (the human brake). The single-pass button stays for a manual tick.
  if (typeof o.onRunLoop === "function" && !o.looping) {
    const b = makeButton({ label: "Run loop", variant: "go", ariaLabel: "Run the autonomous loop", onClick: () => o.onRunLoop() });
    if (b) {
      b.dataset.role = "run-loop";
      controls.appendChild(b);
    }
  }
  if (typeof o.onStop === "function" && o.looping) {
    const b = makeButton({ label: "Stop", variant: "secondary", ariaLabel: "Stop the loop (brake)", onClick: () => o.onStop() });
    if (b) {
      b.dataset.role = "stop-loop";
      b.style.color = "var(--lux-act, #e95c5c)"; // brake-red accent
      b.style.borderColor = "color-mix(in srgb, var(--lux-act, #e95c5c) 50%, var(--lux-border, #2a2f3a))";
      controls.appendChild(b);
    }
  }
  if (typeof o.onRunPass === "function") {
    const runBtn = makeButton({
      label: status.busy ? "Running…" : "Step",
      variant: "secondary",
      ariaLabel: "Run a single loop pass (objective then next step)",
      onClick: () => o.onRunPass(),
    });
    if (runBtn) {
      runBtn.dataset.role = "run-pass";
      if (status.busy || o.looping) runBtn.disabled = true;
      controls.appendChild(runBtn);
    }
  }
  if (controls.childNodes.length) head.appendChild(controls);
  root.appendChild(head);

  // Axonometric cadence line — makes the "verify in ortho before you commit"
  // discipline legible right where the loop is driven. Plain string supplied by
  // the mount (which reads the live per-role cadence); omitted when absent.
  if (o.coordinationLine) {
    const coord = document.createElement("div");
    coord.dataset.role = "coordination-cadence";
    coord.textContent = o.coordinationLine;
    coord.setAttribute(
      "style",
      `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem);display:flex;align-items:center;gap:6px`,
    );
    root.appendChild(coord);
  }

  // Grounding line — the loop's engineered context (approved RCD baseline +
  // parts-bank coverage of this bid's part types), produced by the
  // `loop_context` tool. Supplied directly by the mount (manual Step pass) or
  // absorbed into the autonomous session's context; omitted when neither has it.
  const groundingLine =
    o.contextLine || (o.session && o.session.context && o.session.context.grounding_line) || "";
  if (groundingLine) {
    const ground = document.createElement("div");
    ground.dataset.role = "loop-context";
    ground.textContent = groundingLine;
    ground.setAttribute(
      "style",
      `color:${RIBBON_THEME.read.color};font-size:var(--lux-fs-xs, 0.8rem);display:flex;align-items:center;gap:6px`,
    );
    root.appendChild(ground);
  }

  // 6-phase loop position indicator — shows where this bid is in the closed loop.
  // Phase ids stay (RCD → SD → CPC → PPA → Manufacturing → Field Learning).
  // CPC / PPA chips are leftover labels — not taught stages.
  // The operator-facing 4-stage spine (Bring in / Understand / Decide / Issue) is an abstraction.
  // Phase position is determined from the active tool/category or session state.
  const currentPhaseId = inferCurrentPhase(activity, o.session, vm);
  if (currentPhaseId && PHASE_DEFS.find((p) => p.id === currentPhaseId)) {
    const phaseBar = renderPhaseBar(currentPhaseId);
    root.appendChild(phaseBar);
  }

  // The beats strip.
  const strip = document.createElement("div");
  strip.dataset.role = "beats";
  strip.setAttribute("style", "display:flex;align-items:center;gap:6px;flex-wrap:wrap");
  for (const beat of vm ? vm.beats : []) {
    const active = !!activeCategory && beat.category === activeCategory;
    const chip = document.createElement("span");
    chip.dataset.role = "beat";
    chip.dataset.tool = beat.name;
    chip.dataset.category = beat.category;
    chip.dataset.active = active ? "1" : "0";
    chip.title = `${beat.label}${beat.gated ? " · gated (needs your Accept)" : ""}`;
    chip.setAttribute("style", _beatStyle(beat, { active, busyState: active ? status.busy && activity.state : "" }));
    const g = document.createElement("span");
    g.textContent = beat.glyph;
    g.style.color = beat.color; // glyph always carries the category hue
    chip.appendChild(g);
    chip.appendChild(document.createTextNode(beat.label));
    if (beat.gated) {
      const lock = document.createElement("span");
      lock.dataset.role = "gate-tag";
      lock.textContent = "gate";
      lock.setAttribute("style", "font-size:var(--lux-fs-xs, 0.8rem);letter-spacing:.04em;opacity:.75;text-transform:uppercase");
      chip.appendChild(lock);
    }
    strip.appendChild(chip);
  }
  root.appendChild(strip);

  // VISIBLE_CLIMB_FACE: the climb map as one muted line — planned steps from
  // the ranked plan, supplied by the mount (render stays pure). Advisory;
  // yellow owns the click; never invented future tools.
  if (o.pathLine) {
    const path = document.createElement("div");
    path.dataset.role = "path-ahead";
    path.textContent = o.pathLine;
    path.setAttribute(
      "style",
      `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem);display:flex;align-items:center;gap:6px`,
    );
    root.appendChild(path);
  }

  // Supervised-autonomous run: the session log + (when paused) the write gate.
  if (o.session) {
    const view = runLogView(o.session);
    if (view.beats.length || view.note) {
      if (loopLogIsDiagnosticsOnly(view)) {
        // §12e train 6: "Objective 0% · allocate skipped · derive skipped" on a
        // STEP+PDF bid is honest engine output, not the headline — the FFF
        // counts carry the story; engine text collapses behind Advanced.
        if (o.fffLine) {
          const fff = document.createElement("div");
          fff.dataset.role = "loop-fff-summary";
          fff.textContent = o.fffLine;
          fff.setAttribute("style", `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem)`);
          root.appendChild(fff);
        }
        const det = document.createElement("details");
        det.setAttribute("data-loop-diagnostics", "");
        const sum = document.createElement("summary");
        sum.textContent = tr("Advanced engine diagnostics");
        det.appendChild(sum);
        det.appendChild(_runLog(view));
        root.appendChild(det);
      } else {
        root.appendChild(_runLog(view));
      }
    }
    const pend = o.session.pending;
    if (pend && pend.tool && o.session.status === "paused_gate") {
      root.appendChild(_gateTray(pend, o));
    }
  }
  // Pending single-tool preview tray (manual call path).
  if (o.pending && o.pending.tool) {
    root.appendChild(_pendingTray(o.pending, o));
  }
  return root;
}

/** Pure: which category a tool name belongs to, from the view model. */
export function categoryForTool(vm, tool) {
  if (!vm || !tool) return "";
  const b = (vm.beats || []).find((x) => x.name === tool);
  return b ? b.category : "";
}

const _STATUS_TAG = Object.freeze({
  ran: _MUTED,
  accepted: "var(--lux-go, #5ec06d)",
  rejected: _MUTED,
  skipped: _MUTED,
  error: "var(--lux-act, #e95c5c)",
});

/** Pure: normalise an autonomous session into a render-ready run-log view. */
export function runLogView(session) {
  const s = session && typeof session === "object" ? session : {};
  const beats = (Array.isArray(s.beats) ? s.beats : []).map((b) => {
    const theme = categoryTheme(b && b.category);
    return {
      tool: String((b && b.tool) || ""),
      label: String((b && b.tool) || "").replace(/_/g, " "),
      category: String((b && b.category) || "read"),
      status: String((b && b.status) || ""),
      summary: String((b && b.summary) || ""),
      glyph: theme.glyph,
      color: theme.color,
    };
  });
  return {
    status: String(s.status || "running"),
    note: String(s.note || ""),
    objectivePercent: typeof s.objective_percent === "number" ? s.objective_percent : null,
    beats,
  };
}

function _runLog(view) {
  const wrap = document.createElement("div");
  wrap.dataset.role = "run-log";
  wrap.setAttribute("style", "display:flex;flex-direction:column;gap:3px;padding-top:2px");
  const head = document.createElement("div");
  head.dataset.role = "run-status";
  const pct = view.objectivePercent != null ? ` · objective ${Math.round(view.objectivePercent)}%` : "";
  head.textContent = `Autonomous loop · ${view.status}${pct}${view.note ? ` — ${view.note}` : ""}`;
  head.setAttribute("style", `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem)`);
  wrap.appendChild(head);
  for (const b of view.beats) {
    const row = document.createElement("div");
    row.dataset.role = "run-beat";
    row.dataset.tool = b.tool;
    row.dataset.status = b.status;
    row.setAttribute("style", "display:flex;align-items:center;gap:7px;font-size:var(--lux-fs-xs, 0.8rem)");
    const g = document.createElement("span");
    g.textContent = b.glyph;
    g.style.color = b.color;
    row.appendChild(g);
    const name = document.createElement("span");
    name.textContent = b.label;
    name.setAttribute("style", "color:var(--lux-text-2, #b9c1cc);min-width:120px");
    row.appendChild(name);
    if (b.summary) {
      const sum = document.createElement("span");
      sum.textContent = b.summary;
      sum.setAttribute("style", `color:${_MUTED}`);
      row.appendChild(sum);
    }
    const tag = document.createElement("span");
    tag.textContent = b.status;
    tag.setAttribute("style", `margin-left:auto;color:${_STATUS_TAG[b.status] || _MUTED};font-weight:600`);
    row.appendChild(tag);
    wrap.appendChild(row);
  }
  return wrap;
}

function _gateTray(pending, o) {
  const theme = categoryTheme(pending.category || "generate");
  const tray = document.createElement("div");
  tray.dataset.role = "gate";
  tray.dataset.tool = String(pending.tool);
  tray.setAttribute(
    "style",
    ["display:flex", "align-items:center", "gap:8px", "flex-wrap:wrap", "padding:8px 10px",
      "border-radius:var(--lux-r-card, 8px)", `border:1px solid ${theme.color}`,
      `background:color-mix(in srgb, ${theme.color} 12%, transparent)`].join(";"),
  );
  const label = document.createElement("span");
  label.setAttribute("style", `color:${theme.color};font-weight:600`);
  label.textContent = `${theme.glyph} ${String(pending.tool).replace(/_/g, " ")} — proposed (write-class)`;
  tray.appendChild(label);
  const note = document.createElement("span");
  // Field UAT: "Accept then nothing changed" — say the preview honesty here.
  note.textContent = explainLoopGate(pending.tool);
  note.setAttribute("style", `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem)`);
  tray.appendChild(note);
  const accept = makeButton({ label: "Accept", variant: "go", ariaLabel: `Accept ${pending.tool}`, onClick: () => o.onAccept && o.onAccept(pending) });
  if (accept) {
    accept.dataset.role = "accept-gate";
    accept.style.marginLeft = "auto";
    tray.appendChild(accept);
  }
  const reject = makeButton({ label: "Reject", variant: "secondary", ariaLabel: `Reject ${pending.tool}`, onClick: () => o.onReject && o.onReject(pending) });
  if (reject) {
    reject.dataset.role = "reject-gate";
    tray.appendChild(reject);
  }
  return tray;
}

function _pendingTray(pending, o) {
  const theme = categoryTheme(pending.category || "generate");
  const tray = document.createElement("div");
  tray.dataset.role = "pending";
  tray.dataset.tool = String(pending.tool);
  tray.setAttribute(
    "style",
    [
      "display:flex",
      "align-items:center",
      "gap:8px",
      "flex-wrap:wrap",
      "padding:8px 10px",
      "border-radius:var(--lux-r-card, 8px)",
      `border:1px solid ${theme.color}`,
      `background:color-mix(in srgb, ${theme.color} 10%, transparent)`,
    ].join(";"),
  );
  const label = document.createElement("span");
  label.setAttribute("style", `color:${theme.color};font-weight:600`);
  label.textContent = `${theme.glyph} ${String(pending.tool).replace(/_/g, " ")} — preview ready`;
  tray.appendChild(label);
  if (pending.summary) {
    const sum = document.createElement("span");
    sum.dataset.role = "pending-summary";
    sum.textContent = pending.summary;
    sum.setAttribute("style", "color:var(--lux-text-2, #b9c1cc);font-size:var(--lux-fs-xs, 0.8rem)");
    tray.appendChild(sum);
  }
  const note = document.createElement("span");
  note.textContent = "pending your Accept · not committed";
  note.setAttribute("style", `color:${_MUTED};font-size:var(--lux-fs-xs, 0.8rem)`);
  tray.appendChild(note);

  const acceptBtn = makeButton({
    label: "Accept",
    variant: "go",
    ariaLabel: `Accept ${pending.tool} preview`,
    onClick: () => o.onAccept && o.onAccept(pending),
  });
  if (acceptBtn) {
    acceptBtn.dataset.role = "pending-accept";
    acceptBtn.style.marginLeft = "auto";
    tray.appendChild(acceptBtn);
  }
  const dismissBtn = makeButton({
    label: "Dismiss",
    variant: "secondary",
    ariaLabel: `Dismiss ${pending.tool} preview`,
    onClick: () => o.onDismiss && o.onDismiss(pending),
  });
  if (dismissBtn) {
    dismissBtn.dataset.role = "pending-dismiss";
    tray.appendChild(dismissBtn);
  }
  return tray;
}

/**
 * §12e train 6: TRUE when the autonomous run produced no scenes or no priced
 * BOQ — the "Objective 0% / allocate fabrication skipped / derive boq skipped"
 * a field user read as a failure. The engine text stays readable under
 * *Advanced engine diagnostics*; the headline is the FFF component count the
 * host supplies as `o.fffLine`.
 */
export function loopLogIsDiagnosticsOnly(view) {
  const beats = Array.isArray(view && view.beats) ? view.beats : [];
  return beats.some(
    (b) => b.tool === "allocate_fabrication" && /0 scene|skipped/i.test(b.summary),
  ) || beats.some(
    (b) => b.tool === "derive_boq" && /(^|\D)0 BOQ|skipped|no priced/i.test(b.summary),
  );
}

/** Pure: a short, human summary line for a gated tool's preview output. */
export function previewSummary(tool, output) {
  const out = output && typeof output === "object" ? output : {};
  switch (String(tool)) {
    case "generate_step":
      return out.generated
        ? `STEP generated · ${out.geometry_kind || "parametric"} · ${out.step_bytes_len || 0} bytes`
        : `skipped · ${out.skip_reason || "no geometry"}`;
    case "allocate_fabrication": {
      const a = out.allocation || {};
      return `${a.factories_engaged ?? 0} factory(ies) · ${out.scenes ?? 0} scene(s)`;
    }
    case "align_factory":
      return `${(out.alignments || []).length} factory candidate(s)`;
    case "derive_boq":
      return `${(out.derived_boq || []).length} BOQ line(s)${out.subtotal_php ? ` · ${out.subtotal_php}` : ""}`;
    default:
      return "";
  }
}

/**
 * Mount the loop ribbon into `host` and keep it live. Fetches the catalog; on a
 * null/empty catalog (flag off) hides the host. Exposes `signal()` so the host
 * panel can light beats as REAL work happens (e.g. the RS face generating STEP,
 * the driver seat re-ranking), and a "Run a loop pass" that calls the read/score
 * tools for the active bid.
 *
 * @param {HTMLElement} host
 * @param {object} opts
 * @param {() => Promise<object|null>} opts.loadCatalog   GET /v1/runtime/tools
 * @param {(tool:string, args:object) => Promise<object|null>} [opts.runTool]  POST .../tools/call
 * @param {(payload:object) => Promise<object|null>} [opts.advanceLoop]  POST .../loop/advance (RL-4)
 * @param {() => string} [opts.getActivePrefix]
 * @returns {{ dispose():void, signal(state:string, tool?:string, note?:string):void, refresh():Promise<void> }}
 */
export function mountLoopRibbon(host, opts = {}) {
  if (typeof HTMLElement === "undefined" || !(host instanceof HTMLElement)) {
    return { dispose() {}, signal() {}, refresh: async () => {} };
  }
  let vm = null;
  let disposed = false;
  let activity = { state: "idle" };
  let pending = null;
  let busy = false;
  let session = null; // RL-4 autonomous session
  let autoTimer = null;
  let contextLine = ""; // grounding from the loop_context tool (manual Step path)
  const TICK_MS = 1100; // the loop's own cadence between auto-ticks

  function draw() {
    if (disposed || !vm) return;
    // Loop is "looping" (Stop shown) while running OR paused at a gate.
    const looping = !!session && (session.status === "running" || session.status === "paused_gate");
    // Live axonometric cadence, read fresh each draw (fail-open to "").
    let coordinationLine = "";
    try {
      coordinationLine = axoCadenceRibbonLine(readLiveCadenceState());
    } catch {
      coordinationLine = "";
    }
    // VISIBLE_CLIMB_FACE: the climb map, read fresh each draw (fail-open "").
    let pathLine = "";
    try {
      pathLine = pathAheadLine(buildPathAhead(nextActionPlan.get?.()?.actions));
    } catch {
      pathLine = "";
    }
    try {
      host.replaceChildren(
        renderLoopRibbon(vm, {
          activity: { ...activity, toolCount: vm.toolCount },
          pending,
          session,
          looping,
          coordinationLine,
          contextLine,
          pathLine,
          fffLine: (() => { try { return typeof opts.getFffLine === "function" ? String(opts.getFffLine() || "") : ""; } catch { return ""; } })(),
          onRunPass: typeof opts.runTool === "function" ? runPass : undefined,
          onRunLoop: typeof opts.advanceLoop === "function" ? startLoop : undefined,
          onStop: typeof opts.advanceLoop === "function" ? stopLoop : undefined,
          onAccept: () => gateAccept(),
          onReject: () => gateReject(),
          onDismiss: () => {
            pending = null;
            setActivity("idle");
            draw();
          },
        }),
      );
    } catch {
      /* a render fault must not kill the loop */
    }
  }

  function setActivity(state, tool = "", note = "", inPanel = "") {
    activity = { state, tool, category: tool ? categoryForTool(vm, tool) : "", note, inPanel };
  }

  // External hook: the host lights a beat as real work happens.
  function signal(state, tool = "", note = "", inPanel = "") {
    if (disposed) return;
    setActivity(state, tool, note, inPanel);
    draw();
  }

  async function runPass() {
    if (busy || disposed || typeof opts.runTool !== "function") return;
    const prefix = String((opts.getActivePrefix && opts.getActivePrefix()) || "").trim();
    busy = true;
    try {
      // Context engineering first: ground the pass in the RCD baseline +
      // parts-bank coverage before scoring/re-ranking (fail-open to no line).
      setActivity("working", "loop_context", "OpenClaw is grounding the loop…");
      draw();
      try {
        const ctx = await opts.runTool("loop_context", prefix ? { key_prefix: prefix } : {});
        contextLine = String((ctx && ctx.output && ctx.output.grounding_line) || "");
      } catch {
        contextLine = "";
      }
      setActivity("working", "runtime_objective", "OpenClaw is scoring the objective…");
      draw();
      const obj = await opts.runTool("runtime_objective", prefix ? { key_prefix: prefix } : {});
      setActivity("working", "next_step", "OpenClaw is re-ranking the next step…");
      draw();
      const nxt = await opts.runTool("next_step", prefix ? { key_prefix: prefix } : {});
      const pct = obj && obj.output && obj.output.percent;
      const ns = nxt && nxt.output && nxt.output.next_step;
      const note = ns && ns.title ? `Next: ${ns.title}${pct != null ? ` · objective ${Math.round(pct)}%` : ""}` : "Loop clean — nothing to act on.";
      setActivity("done", "", note);
    } catch {
      setActivity("error", "", "A tool was unavailable.");
    } finally {
      busy = false;
      draw();
    }
  }

  // --- RL-4 supervised-autonomous driver ------------------------------------
  // The agent walks the pipeline on its own cadence; the human reacts (Accept),
  // brakes (Stop), or changes direction (Steer = restart). Reads auto-run; every
  // write-class tool pauses at a gate. Stateless: the session round-trips.
  async function _advance(payload) {
    if (typeof opts.advanceLoop !== "function") return session;
    try {
      const r = await opts.advanceLoop(payload);
      return r && r.session ? r.session : session;
    } catch {
      return session;
    }
  }

  function _reflect() {
    if (!session) return;
    if (session.pending && session.pending.tool) {
      setActivity("generating", session.pending.tool, session.note || "Awaiting your Accept…");
      return;
    }
    const last = session.beats && session.beats[session.beats.length - 1];
    if (last) setActivity(last.status === "error" ? "error" : "working", last.tool, session.note || "");
  }

  function _clearTimer() {
    if (autoTimer) {
      try {
        clearTimeout(autoTimer);
      } catch {
        /* idempotent */
      }
      autoTimer = null;
    }
  }

  async function startLoop() {
    if (disposed || typeof opts.advanceLoop !== "function") return;
    _clearTimer();
    const prefix = String((opts.getActivePrefix && opts.getActivePrefix()) || "").trim();
    setActivity("working", "", "OpenClaw is running the loop…");
    session = await _advance({ key_prefix: prefix }); // fresh session (no tick)
    if (disposed) return;
    draw();
    tickLoop();
  }

  async function tickLoop() {
    if (disposed || !session || session.status !== "running") {
      _settle();
      return;
    }
    session = await _advance({ session });
    if (disposed) return;
    _reflect();
    draw();
    if (session && session.status === "running") {
      autoTimer = setTimeout(tickLoop, TICK_MS);
    } else {
      _settle();
    }
  }

  function _settle() {
    _clearTimer();
    if (session && session.status === "paused_gate") {
      _reflect(); // waiting on the human; Accept resumes the cadence
    } else if (session && session.status === "done") {
      setActivity(
        "done",
        "",
        session.note ||
          "Loop complete — previews only; durable decisions stay on the rows below / Withdraw.",
      );
    } else {
      setActivity("idle", "", session ? session.note : "");
    }
    draw();
  }

  async function gateAccept() {
    if (disposed || !session || session.status !== "paused_gate") return;
    const before = session;
    setActivity("working", session.pending && session.pending.tool, "OpenClaw is running the step…");
    draw();
    session = await _advance({ session, action: "accept" });
    if (disposed) return;
    // Field UAT: a failed advance silently re-painted the same gate — the
    // tester read it as "Accept did nothing". Name the failure instead.
    if (session === before && session.status === "paused_gate") {
      setActivity(
        "error",
        session.pending && session.pending.tool,
        "Accept didn't reach the gateway — try again (the gate is unchanged).",
      );
      draw();
      return;
    }
    _reflect();
    draw();
    tickLoop();
  }

  async function gateReject() {
    if (disposed || !session || session.status !== "paused_gate") return;
    // VISIBLE_CLIMB_BRIDGE: a human correcting the co-pilot's path is a
    // counted friction signal (aggregate) — never a scolding, never a block.
    try {
      const { noteFriction } = await import("./friction_evidence.js");
      noteFriction("path_correction", "runtime_loop");
    } catch {
      /* best-effort side hook */
    }
    session = await _advance({ session, action: "reject" });
    if (disposed) return;
    _reflect();
    draw();
    tickLoop();
  }

  async function stopLoop() {
    _clearTimer();
    if (session) session = await _advance({ session, action: "brake" });
    if (disposed) return;
    setActivity("idle", "", (session && session.note) || "Stopped.");
    draw();
  }

  async function refresh() {
    let catalog = null;
    try {
      catalog = typeof opts.loadCatalog === "function" ? await opts.loadCatalog() : null;
    } catch {
      catalog = null;
    }
    if (disposed) return;
    const next = ribbonViewModel(catalog);
    if (!next.toolCount) {
      vm = null;
      // FAIL-OPEN but NEVER silent. This used to set display:none, so a user who
      // finally found Decision Space saw *nothing* where the tool loop belongs —
      // exactly the "the ribbon tools can't be found" report. Render a visible,
      // diagnosable line instead so the state is always legible.
      try {
        host.replaceChildren(renderRibbonUnavailable());
        host.style.display = "";
      } catch {
        /* idempotent */
      }
      return;
    }
    vm = next;
    try {
      host.style.display = "";
    } catch {
      /* idempotent */
    }
    draw();
  }

  void refresh();
  return {
    dispose() {
      disposed = true;
      _clearTimer();
      try {
        host.replaceChildren();
      } catch {
        /* idempotent */
      }
    },
    signal,
    refresh,
  };
}
