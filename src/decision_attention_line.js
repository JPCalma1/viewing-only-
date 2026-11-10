/**
 * Shared attention headline with a by-surface breakdown when useful.
 */
import { tr } from "./i18n.js";

const SURFACE_ORDER = ["step_review", "decision_space", "procurement", "deliverables"];

function surfaceLabel(surface, n) {
  switch (surface) {
    case "step_review":
      return n === 1 ? tr("STEP Decision") : tr("STEP Decisions");
    case "decision_space":
      return tr("Decision Space");
    case "procurement":
      return n === 1 ? tr("Purchase order") : tr("Purchase orders");
    case "deliverables":
      return n === 1 ? tr("Deliverable") : tr("Deliverables");
    default:
      return String(surface);
  }
}

export function attentionParts(bySurface) {
  if (!bySurface || typeof bySurface !== "object") return [];
  return Object.entries(bySurface)
    .filter(([, slot]) => (
      slot !== null &&
      typeof slot === "object" &&
      Number.isFinite(slot.open) &&
      slot.open > 0
    ))
    .map(([surface, slot]) => ({
      surface,
      open: slot.open,
      label: surfaceLabel(surface, slot.open),
    }))
    .sort((a, b) => {
      const aOrder = SURFACE_ORDER.indexOf(a.surface);
      const bOrder = SURFACE_ORDER.indexOf(b.surface);
      const aRank = aOrder < 0 ? SURFACE_ORDER.length : aOrder;
      const bRank = bOrder < 0 ? SURFACE_ORDER.length : bOrder;
      return aRank - bRank || a.surface.localeCompare(b.surface);
    });
}

export function attentionText(openCount, bySurface) {
  const n = Number(openCount);
  if (!Number.isFinite(n) || n <= 0) return "";
  const head = `${n} ${tr("need attention")}`;
  const parts = attentionParts(bySurface);
  if (parts.length < 2) return head;
  return `${head} (${parts.map((p) => `${p.open} ${p.label}`).join(" · ")})`;
}
