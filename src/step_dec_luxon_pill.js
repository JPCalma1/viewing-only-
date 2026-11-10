/**
 * Paint STEP-decision status readings as luxon-pill (TARGET_STATE P6 hop 42).
 * Derive maps may still return step-dec-pill cls strings (specs lock those).
 * ui/pill.js stays out of the entry chunk.
 */

export function stepDecToneFromCls(cls) {
  const s = String(cls || "");
  if (s.includes("decided")) return "decided";
  if (s.includes("proposed")) return "proposed";
  return "idle";
}

export function paintStepDecLuxonPill({ cls, text } = {}) {
  const n = document.createElement("span");
  n.setAttribute("class", "luxon-pill");
  n.setAttribute("data-step-dec", "");
  n.setAttribute("data-step-dec-tone", stepDecToneFromCls(cls));
  n.textContent = text == null ? "" : String(text);
  return n;
}
