/**
 * E7 — Open μ is the accepted dry, or names why dry cannot write live μ.
 * After Open, See seeks leftover FFF on the named volume (EVENT_VOLUME.md).
 * Not on the entry graph — I-01 and tests import this leaf.
 */
import { paintSeeVolumeChip, sceneIdsFromDoc } from "./viewer_climb_volume.js";
import { paintSeeIssue, volumesChangedFirst } from "./viewer_climb_see_issue.js";

export const DRY_NOT_LIVE = "dry_cannot_write_live_mu";

/**
 * After Open, paint #luxon-scene-volume-hud from GET catch.volumes.
 * No place — no run. Exact scene id only. Never a painted Fit.
 * @param {Document|null|undefined} doc
 * @param {{ catch?: { volumes?: object } }|null|undefined} state
 * @param {{ sceneIds?: string[] }} [opts]
 */
export function paintOpenVolume(doc, state, opts = {}) {
  if (!doc?.createElement) return null;
  const catchBlock = state && state.catch && typeof state.catch === "object" ? state.catch : null;
  const volumes = catchBlock && catchBlock.volumes && typeof catchBlock.volumes === "object"
    ? catchBlock.volumes
    : null;
  const spaces = volumes && Array.isArray(volumes.spaces)
    ? volumes.spaces.map(String).filter(Boolean)
    : [];
  const mesh = sceneIdsFromDoc(doc);
  const sceneIds = Array.isArray(opts.sceneIds) ? opts.sceneIds : [...spaces, ...mesh];
  const el = paintSeeVolumeChip(doc, { volumes: volumesChangedFirst(volumes), sceneIds });
  paintSeeIssue(doc, state, opts);
  return el;
}

export function attachOpenClock(el, step, opts = {}) {
  if (!el || !step || step.id !== "open") return el;
  const reason = String(step.reason || "").trim();
  const dry = String(step.dry_run_id || "").trim();
  if (dry.startsWith("dry-")) el.setAttribute("data-dry-run-id", dry);
  if (opts.state) {
    paintOpenVolume(opts.document || el.ownerDocument, opts.state, opts);
  }
  if (reason !== DRY_NOT_LIVE) return el;
  el.removeAttribute("data-ready");
  el.setAttribute("data-reason", reason);
  el.setAttribute("data-open-snapshot", "1");
  const fff = Array.isArray(step.fff_authored) ? step.fff_authored : [];
  const labels = { form: "Form", formless: "Formless", fix: "Fix" };
  const rich = step.richness && typeof step.richness === "object" ? step.richness : {};
  const snap = [
    dry,
    ...fff.map((n) => labels[n] || n),
    String(rich.boq || "").trim() ? "BOQ" : "",
    String(rich.parts || "").trim() ? "parts" : "",
  ].filter(Boolean);
  const prev = String(el.getAttribute("title") || "").trim();
  const extra = [...snap, reason].filter((bit) => bit && !prev.includes(bit));
  if (extra.length) {
    el.setAttribute("title", prev ? `${prev} · ${extra.join(" · ")}` : extra.join(" · "));
  }
  return el;
}
