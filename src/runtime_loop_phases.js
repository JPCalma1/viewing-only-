/**
 * 6-phase closed-loop position — phase definitions, inference, and the bar.
 *
 * Split out of ``runtime_loop_ribbon.js`` to keep that file within its frozen
 * line budget. Phase ids stay for inference (RCD → SD → CPC → PPA →
 * Manufacturing → Field Learning). CPC / PPA chips are leftover labels —
 * not taught stages. Spine (Bring in / Understand / Decide / Issue) is the
 * operator abstraction; each phase still carries its spine stage for colour.
 *
 * Pure view helpers — no fetch, no bus (same doctrine as the ribbon render).
 */
import { stageColor } from "./spine_stage_nav.js";
import { LOOP_PHASE_LEFTOVER_FACE } from "./sos_doctrine.js";

const _MUTED = "var(--lux-text-muted, #9aa1ad)";

export const PHASE_DEFS = Object.freeze([
  { id: "rcd", label: "RCD", fullLabel: "Reference Condition Database", spineStage: "bring_in" },
  { id: "sd", label: "SD", fullLabel: "Scene Distribution", spineStage: "understand" },
  { id: "cpc", label: "CPC leftover", fullLabel: "CPC leftover — not a taught stage", spineStage: "decide", leftover: true },
  { id: "ppa", label: "PPA leftover", fullLabel: "PPA leftover — not the climb (planner API at most)", spineStage: "decide", leftover: true },
  { id: "manufacturing", label: "Mfg", fullLabel: "Manufacturing", spineStage: "issue" },
  { id: "field_learning", label: "Field", fullLabel: "Field Learning", spineStage: "issue" },
]);

/**
 * Map a tool name to a 6-phase loop phase.
 * This is a simplified inference; in production this would read from tool metadata.
 * @param {string} tool
 * @returns {string|null}
 */
function _phaseForTool(tool) {
  const t = String(tool || "").toLowerCase();
  // RCD: baseline ingestion, reference condition queries
  if (t.includes("rcd") || t.includes("baseline") || t.includes("reference")) return "rcd";
  // SD: scene distribution, context generation
  if (t.includes("sd") || t.includes("scene") || t.includes("distribution")) return "sd";
  // CPC leftover: sprint / prompt tools still infer this id — not a taught stage
  if (t.includes("cpc") || t.includes("sprint") || t.includes("prompt")) return "cpc";
  // PPA: aggregation, vendor matching, fabrication readiness
  if (t.includes("ppa") || t.includes("aggregation") || t.includes("vendor") || t.includes("fabrication")) return "ppa";
  // Manufacturing: production tracking, quality management
  if (t.includes("manufacturing") || t.includes("production") || t.includes("quality")) return "manufacturing";
  // Field Learning: post-installation data, learning feedback
  if (t.includes("field") || t.includes("learning") || t.includes("feedback")) return "field_learning";
  return null;
}

/**
 * Map a tool category to a 6-phase loop phase.
 * @param {string} category
 * @returns {string|null}
 */
function _phaseForCategory(category) {
  const c = String(category || "").toLowerCase();
  // read/derive → RCD/SD (understanding phase)
  if (c === "read" || c === "derive") return "sd";
  // generate → CPC leftover (inference id only)
  if (c === "generate") return "cpc";
  // align/score → PPA/Manufacturing (alignment phase)
  if (c === "align" || c === "score") return "ppa";
  return null;
}

/**
 * Infer the current 6-phase loop phase from activity state.
 * Maps tool categories and tool names to phases for phase position display.
 * @param {{state?:string, tool?:string, category?:string}} activity
 * @param {{pending?:object, beats?:object[], status?:string}} session
 * @param {{beats?:object[]}} vm
 * @returns {string|null} Phase id (rcd, sd, cpc, ppa, manufacturing, field_learning) or null
 */
export function inferCurrentPhase(activity, session, vm) {
  // First check pending tool (gate pause)
  const pendingTool = (session && session.pending && session.pending.tool) || "";
  if (pendingTool) return _phaseForTool(pendingTool);

  // Then check active tool
  const activeTool = (activity && activity.tool) || "";
  if (activeTool) return _phaseForTool(activeTool);

  // Then check category for phase inference
  const activeCategory = String((activity && activity.category) || "").toLowerCase();
  if (activeCategory) return _phaseForCategory(activeCategory);

  // Default: infer from session beats (most recent beat)
  const beats = (session && session.beats) || [];
  if (beats.length) {
    const last = beats[beats.length - 1];
    const lastTool = (last && last.tool) || "";
    if (lastTool) return _phaseForTool(lastTool);
  }

  return null;
}

/**
 * Render the 6-phase loop position indicator bar.
 * Shows all phases with the current phase highlighted.
 * @param {string} currentPhaseId
 * @returns {HTMLElement}
 */
export function renderPhaseBar(currentPhaseId) {
  const bar = document.createElement("div");
  bar.dataset.role = "phase-bar";
  bar.setAttribute(
    "style",
    `display:flex;align-items:center;gap:4px;padding:6px 0;border-top:1px solid var(--lux-border,#2c2f36);` +
      `margin-top:4px;font-size:var(--lux-fs-xs, 0.8rem);`,
  );

  const label = document.createElement("span");
  label.textContent = "Closed loop:";
  label.title = LOOP_PHASE_LEFTOVER_FACE;
  label.style.color = _MUTED;
  bar.appendChild(label);

  PHASE_DEFS.forEach((phase, idx) => {
    const isCurrent = phase.id === currentPhaseId;
    const spineStage = phase.spineStage;
    const color = stageColor(spineStage);

    const chip = document.createElement("span");
    chip.dataset.phase = phase.id;
    chip.dataset.current = isCurrent ? "1" : "0";
    if (phase.leftover) chip.dataset.leftover = "1";
    chip.textContent = phase.label;
    chip.title = phase.fullLabel;

    const bgPct = isCurrent ? 100 : 0;
    const borderPct = isCurrent ? 100 : 42;

    chip.setAttribute(
      "style",
      `padding:3px 6px;border-radius:10px;` +
        `background:color-mix(in srgb, ${color.accent} ${bgPct}%, transparent);` +
        `border:1px solid color-mix(in srgb, ${color.accent} ${borderPct}%, var(--lux-border, #2a2f36));` +
        `color:${isCurrent ? color.accent : _MUTED};` +
        `font-weight:${isCurrent ? "600" : "400"};` +
        `transition:all 0.2s ease-in-out;`,
    );

    // Add arrow separator between phases (except after last)
    if (idx < PHASE_DEFS.length - 1) {
      const arrow = document.createElement("span");
      arrow.textContent = "→";
      arrow.style.color = "var(--lux-border, #2c2f36)";
      arrow.style.opacity = "0.5";
      bar.appendChild(chip);
      bar.appendChild(arrow);
    } else {
      bar.appendChild(chip);
    }
  });

  return bar;
}
