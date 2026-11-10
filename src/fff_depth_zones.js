/**
 * FFF depth zones — staged UI for Feed · Formations · Detail.
 *
 * Compact: rail + one expanded zone. Later stages stay collapsed
 * ("waiting on upstream"). Same Do this #1 pathway — not a second GPS.
 */

import { tr } from "./i18n.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { paintReconstructionItems, paintReconstructionRequirements } from "./pdf_reconstruction_open.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import {
  FFF_DEPTH_STAGES_FACE,
  FFF_DEPTH_STAGES_BRIDGE,
} from "./sos_doctrine.js";
import {
  FFF_DEPTH_COLOR_FACE,
  fffDepthPaintTone,
  fffDepthStageColor,
} from "./fff_depth_stages.js";

const STYLE_ID = "luxon-fff-depth-zones-styles";

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent =
    ".fff-depth{margin:0 0 10px;padding:10px 12px 8px;border:1px solid var(--lux-border,#30343c);border-radius:9px;background:var(--lux-bg-1,#16181d)}" +
    ".fff-depth__face,.fff-depth__legend,.fff-depth__caption{margin:0 0 8px;font-size:var(--lux-fs-xs,0.8rem);line-height:1.35;color:var(--lux-text-muted,#9aa1ad)}" +
    ".fff-depth__caption{color:var(--lux-text,#cfd3da)}" +
    ".fff-depth__rail{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 6px}" +
    ".fff-depth__arrow{font-size:var(--lux-fs-xs,0.8rem);color:var(--lux-text-muted,#6b7280)}" +
    ".fff-depth__zone{margin:0 0 6px;border:1px solid var(--lux-border,#30343c);border-radius:7px;background:rgba(0,0,0,0.15)}" +
    '.fff-depth__zone[open][data-depth-zone="feed"]{border-color:var(--lux-stage-feed,#3fb6b6);background:var(--lux-stage-feed-tint,rgba(63,182,182,0.14))}' +
    '.fff-depth__zone[open][data-depth-zone="formations"]{border-color:var(--lux-stage-formations,#4a90e2);background:var(--lux-stage-formations-tint,rgba(74,144,226,0.14))}' +
    '.fff-depth__zone[open][data-depth-zone="detail"]{border-color:var(--lux-stage-detail,#e0883a);background:var(--lux-stage-detail-tint,rgba(224,136,58,0.14))}' +
    ".fff-depth__zone summary{cursor:pointer;padding:7px 10px;font-size:var(--lux-fs-xs,0.8rem);font-weight:700;color:var(--lux-text,#e5e7eb)}" +
    ".fff-depth__zone p{margin:0 10px 8px;font-size:var(--lux-fs-xs,0.8rem);line-height:1.45;color:var(--lux-text-muted,#9aa1ad)}" +
    ".fff-depth__zone .fff-depth__actions{margin:0 10px 10px}" +
    ".fff-depth__facets{display:flex;flex-wrap:wrap;gap:6px;margin:0 10px 8px}" +
    ".fff-depth__facet{font-size:var(--lux-fs-xs,0.8rem);font-weight:700;letter-spacing:0.02em}";
  doc.head.appendChild(style);
}

function applyStagePaint(el, stageId, state) {
  if (!el) return;
  const tone = fffDepthPaintTone(stageId, state);
  el.style.color = tone.fg;
  el.style.border = `1px solid ${tone.border}`;
  el.style.background = tone.bg;
  el.style.opacity = tone.opacity;
  if (state === "owed") {
    el.style.textDecoration = "underline";
    el.style.textUnderlineOffset = "2px";
  }
}

function stateTone(state) {
  if (state === "cleared") return "var(--lux-ok,#6fbf73)";
  if (state === "owed") return "var(--lux-next-text,#f0e6c0)";
  return "var(--lux-text-muted,#6b7280)";
}

function stateTip(state) {
  if (state === "cleared") return "Cleared on this reading (evidence).";
  if (state === "owed") return "Owed now — this is the active FFF depth.";
  return "Waiting on upstream evidence — not skipped.";
}

/**
 * Thin rail for One Move (no zone bodies).
 * @param {HTMLElement} host
 * @param {object|null|undefined} model  buildFffDepthStageModel result
 * @param {{ document?: Document }} [opts]
 */
export function renderFffDepthRail(host, model, opts = {}) {
  if (!host || !model || !Array.isArray(model.stages) || !model.stages.length) {
    return;
  }
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  const rail = doc.createElement("div");
  rail.className = "fff-depth__rail";
  rail.dataset.fffDepthRail = "1";
  rail.dataset.active = String(model.active || "");
  model.stages.forEach((stage, i) => {
    if (i > 0) {
      const arrow = doc.createElement("span");
      arrow.className = "fff-depth__arrow";
      arrow.textContent = "·";
      rail.appendChild(arrow);
    }
    const chip = doc.createElement("span");
    chip.setAttribute("class", "luxon-pill luxon-pill--idle");
    chip.dataset.luxonPill = "idle";
    chip.dataset.depthStage = stage.id;
    chip.dataset.depthState = stage.state;
    chip.dataset.depthHue = fffDepthStageColor(stage.id)?.hue || "";
    applyStagePaint(chip, stage.id, stage.state);
    const hueName = stage.color?.name || fffDepthStageColor(stage.id)?.name || "";
    chip.title = hueName
      ? `${tr(hueName)} · ${tr(stateTip(stage.state))}`
      : tr(stateTip(stage.state));
    chip.textContent = tr(stage.short);
    rail.appendChild(chip);
  });
  rail.title = tr(model.colorFace || FFF_DEPTH_COLOR_FACE);
  host.appendChild(rail);
}

/**
 * Staged zones — active zone open; later stages collapsed.
 * @param {HTMLElement|null} host
 * @param {object|null|undefined} model
 * @param {{
 *   document?: Document,
 *   showRail?: boolean,
 *   omitPathway?: boolean,
 *   panelId?: string,
 * }} [opts]
 */
export function renderFffDepthZones(host, model, opts = {}) {
  if (!host) return;
  host.replaceChildren();
  if (!model || !Array.isArray(model.stages) || !model.stages.length) return;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  host.dataset.fffDepthZones = "1";
  host.dataset.active = String(model.active || "");

  const box = doc.createElement("section");
  box.className = "fff-depth";
  box.dataset.fffDepth = "1";

  const face = doc.createElement("p");
  face.className = "fff-depth__face";
  face.dataset.fffDepthFace = "1";
  face.textContent = tr(model.face || FFF_DEPTH_STAGES_FACE);
  face.title = tr(FFF_DEPTH_STAGES_BRIDGE);
  box.appendChild(face);

  if (opts.showRail !== false) {
    renderFffDepthRail(box, model, { document: doc });
  }

  const legend = doc.createElement("p");
  legend.className = "fff-depth__legend";
  legend.dataset.fffDepthLegend = "1";
  legend.textContent = tr(model.colorFace || FFF_DEPTH_COLOR_FACE);
  box.appendChild(legend);

  if (model.caption) {
    const cap = doc.createElement("p");
    cap.className = "fff-depth__caption";
    cap.dataset.fffDepthCaption = "1";
    cap.textContent = tr(model.caption);
    const activeHue = fffDepthStageColor(model.active);
    if (activeHue) cap.style.color = activeHue.fg;
    box.appendChild(cap);
  }

  const panelId = String(opts.panelId || model.panelId || "").trim();
  for (const stage of model.stages) {
    const zone = doc.createElement("details");
    zone.className = "fff-depth__zone";
    zone.dataset.depthZone = stage.id;
    zone.dataset.depthState = stage.state;
    zone.open = Boolean(stage.active);
    const sum = doc.createElement("summary");
    const waitNote = stage.active
      ? ""
      : stage.state === "wait"
        ? ` · ${tr("waiting on upstream")}`
        : stage.state === "cleared"
          ? ` · ${tr("cleared on this reading")}`
          : "";
    sum.textContent = `${tr(stage.label)} — ${tr(stage.role)}${waitNote}`;
    zone.appendChild(sum);
    if (stage.body) {
      const body = doc.createElement("p");
      body.dataset.depthBody = "1";
      body.textContent = tr(stage.body);
      zone.appendChild(body);
    }
    if (stage.evidence) {
      const ev = doc.createElement("p");
      ev.dataset.depthEvidence = "1";
      ev.textContent = stage.evidence;
      zone.appendChild(ev);
    }
    if (Array.isArray(stage.facets) && stage.facets.length) {
      const facets = doc.createElement("div");
      facets.className = "fff-depth__facets";
      facets.dataset.depthFacets = "1";
      for (const facet of stage.facets) {
        const chip = doc.createElement("span");
        chip.className = "fff-depth__facet";
        chip.dataset.facet = facet.id;
        chip.dataset.facetState = facet.state;
        chip.style.color = stateTone(facet.state);
        chip.title = tr(facet.line || stateTip(facet.state));
        chip.textContent = tr(facet.label);
        facets.appendChild(chip);
      }
      zone.appendChild(facets);
    }
    if (stage.after) {
      const after = doc.createElement("p");
      after.dataset.depthAfter = "1";
      after.textContent = tr(stage.after);
      zone.appendChild(after);
    }
    if (stage.active && panelId && !opts.omitPathway) {
      const actions = doc.createElement("div");
      actions.className = "fff-depth__actions";
      actions.appendChild(
        pathwayButton(doThisPathwayLabel(panelId), { id: panelId }, {
          document: doc,
          next: true,
          primary: true,
        }),
      );
      zone.appendChild(actions);
    }
    box.appendChild(zone);
  }
  const openManifest = getOpenManifest();
  paintReconstructionItems(box, openManifest);
  paintReconstructionRequirements(box, openManifest);
  host.appendChild(box);
}
