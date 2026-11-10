import { panesGlmPin } from "../panes_glm_context.js";

const HOW_TO = /^\s*(how do i|how to|how can i|paano)\b/i;
const BID =
  /\b(where did|where from|what changed|waiting on me|engineering case|dry run|what is in (?:this |the )?pack|pack contents|bid status|which revision|why is .* stale|priced boq|moved quantit\w*|production handoff|reuse recommendation)\b/i;
const PINNED_ASK =
  /^\s*(what|where|why|which|who|when|is|are|can|does|do|check|explain|tell)\b/i;

export function isHowToQuestion(text) {
  return HOW_TO.test(String(text || ""));
}

function pinnedCompassAsk(raw) {
  const pin = panesGlmPin.get();
  if (!pin || (!pin.card && !pin.pickedEntity)) return false;
  return raw.includes("?") || PINNED_ASK.test(raw);
}

export function shouldUseCompassToolLoop(text) {
  const raw = String(text || "");
  if (!raw.trim() || isHowToQuestion(raw)) return false;
  if (BID.test(raw)) return true;
  return pinnedCompassAsk(raw);
}

/**
 * Read active Three-Pane scope from DOM dataset and middle preview strip.
 * Pure / fail-open so it never imports main.js or grows the entry bundle.
 * @param {Document|null} [doc]
 */
export function readThreePaneScopeForChat(
  doc = typeof document !== "undefined" ? document : null,
) {
  const ds = doc?.documentElement?.dataset;
  if (!ds) return null;
  const layout = String(ds.layout || "").trim();
  const modality = String(ds.panesModality || "all").trim() || "all";
  const source = String(ds.panesSource || "all").trim() || "all";
  const place = String(ds.panesPlace || "all").trim() || "all";
  const sheet = String(ds.panesSheet || "all").trim() || "all";
  const previewEl = doc.querySelector?.("[data-panes-middle-preview]");
  const preview = String(previewEl?.getAttribute?.("data-panes-middle-preview") || "").trim();
  if (
    layout !== "panes" &&
    modality === "all" &&
    source === "all" &&
    place === "all" &&
    sheet === "all" &&
    !preview
  ) {
    return null;
  }
  return { layout: layout || "panes", modality, source, place, sheet, preview };
}
