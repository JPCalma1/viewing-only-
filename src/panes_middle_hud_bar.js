/**
 * Phase 24 S2 — sleek single-line middle HUD bar + collapsible Diagnostics pill.
 *
 * `paintMiddleHudBar` rebuilds `[data-panes-middle-result]` as one compact line:
 * Breadcrumb · Snapshot · Scope chips · MAI step pill (reached/total) · Next move ·
 * Preview state · Reset filters. The secondary diagnostic blocks (`boqJoin`,
 * `pdfBoq`, `journeyEvidence`) move inside a `Diagnostics (N) ▾` pill whose flyout
 * is absolutely positioned below the strip — the strip stays one line high even
 * when open. Zero diagnostic items renders no pill, never an empty bucket.
 * Every `data-panes-middle-*` selector stays on the same content (§24b).
 */
import { paintBoqJoinDiagnostics } from "./boq_join_diagnostics.js";
import { getFffLensSpec } from "./fff_isolation_lens.js";
import { tr } from "./i18n.js";
import { paintJourneyEvidence } from "./journey_evidence_strip.js";
import { panelForMaiStep } from "./mai_step_read.js";
import { paintPdfBoqAssemblyCard } from "./pdf_boq_assembly_card.js";
import { pathwayButton } from "./pathway_button.js";

function chip(doc, attr, text) {
  const el = doc.createElement("span");
  el.setAttribute(attr, "1");
  el.textContent = text;
  return el;
}

/**
 * @param {HTMLElement} el the `[data-panes-middle-result]` strip
 * @param {object} ctx
 * @param {Document} ctx.document
 * @param {object} ctx.summary `buildMiddleSynthesizedResult` output
 * @param {number} [ctx.matchedRowCount]
 * @param {Array} [ctx.assemblies] PDF+BOQ assembly rows for the no-CAD card
 * @param {{stage: string, prefix: string}|null} [ctx.evidence] journey evidence pair
 * @param {(step: string) => void} [ctx.onNextStep] MAI next-step door click
 * @param {() => void} [ctx.onClearPreview]
 * @param {() => void} [ctx.onResetScope]
 */
function subBtn(doc, attr, label, onClick) {
  const b = doc.createElement("button");
  b.type = "button";
  b.className = "spine-subnav-btn";
  b.setAttribute(attr, "1");
  b.textContent = tr(label);
  b.addEventListener("click", onClick);
  return b;
}

export function paintMiddleHudBar(el, ctx = {}) {
  const doc = ctx.document || el.ownerDocument || document;
  const summary = ctx.summary && typeof ctx.summary === "object" ? ctx.summary : {};
  el.textContent = "";
  el.style.position = "relative";

  if (summary.breadcrumb) el.appendChild(chip(doc, "data-panes-middle-breadcrumb", summary.breadcrumb));
  const sumSpan = chip(doc, "data-panes-middle-summary", summary.line || "");
  if (summary.lens?.id) sumSpan.setAttribute("data-fff-lens", summary.lens.id);
  if (summary.lens?.summary) sumSpan.title = summary.lens.summary;
  el.appendChild(sumSpan);

  if (summary.asOf) el.appendChild(chip(doc, "data-panes-middle-as-of", `${tr("As of")} ${summary.asOf}`));
  const placeId = String(summary.scope?.place || summary.place || "all");
  if (placeId !== "all") el.appendChild(chip(doc, "data-panes-middle-place", placeId));
  const sheetId = String(summary.preview?.sheet || summary.scope?.sheet || summary.sheet || "all");
  if (sheetId !== "all") el.appendChild(chip(doc, "data-panes-middle-sheet", sheetId));

  if (summary.maiSummary) {
    el.appendChild(chip(doc, "data-panes-middle-mai", `${tr("Steps")}: ${summary.maiSummary.label}`));
    const nextStep = String(summary.maiSummary.nextStep || "").trim();
    const door = nextStep ? panelForMaiStep(nextStep) : null;
    if (door) {
      if (door.honest) el.appendChild(chip(doc, "data-panes-middle-honest", tr(door.honest)));
      const nextBtn = pathwayButton(door.label, { id: door.id }, {
        document: doc,
        next: true,
        onClick: () => ctx.onNextStep?.(nextStep),
      });
      nextBtn.setAttribute("data-panes-middle-next-step", nextStep);
      el.appendChild(nextBtn);
    }
  }

  const previewModality = String(summary.preview?.modality || "").trim().toLowerCase();
  const scopeSpecific = summary.scope?.modality && summary.scope.modality !== "all";
  if (scopeSpecific || (previewModality && previewModality !== "all")) {
    const lens = scopeSpecific ? summary.lens : getFffLensSpec(previewModality);
    el.appendChild(chip(doc, "data-panes-middle-actor", `${lens?.actor || ""} · ${lens?.role || ""}`));
  }

  if (summary.preview) {
    const prevWrap = doc.createElement("span");
    prevWrap.setAttribute("data-panes-middle-preview", summary.preview.id);
    const count = Number(ctx.matchedRowCount) || 0;
    prevWrap.textContent = ` · ${summary.previewLine || ""}${count > 0 ? ` · ${count} ${tr("matched")}` : ""}`;
    el.appendChild(prevWrap);
    el.appendChild(subBtn(doc, "data-panes-middle-clear", "Clear preview", () => ctx.onClearPreview?.()));
    const ownerId = String(summary.preview.panelId || "").trim();
    if (ownerId) {
      const owner = pathwayButton(
        String(summary.preview.doorLabel || "").trim() || "Open owning screen →",
        { id: ownerId },
        { quiet: true, document: doc },
      );
      owner.setAttribute("data-panes-middle-open-owner", "1");
      el.appendChild(owner);
    }
  }

  if (summary.scopeFiltered) {
    el.appendChild(subBtn(doc, "data-panes-reset-scope", "Reset filters", () => ctx.onResetScope?.()));
  }

  const boqJoin = Array.isArray(summary.boqJoin) ? summary.boqJoin : [];
  const assemblies = Array.isArray(ctx.assemblies) ? ctx.assemblies : [];
  const evidence = ctx.evidence && ctx.evidence.stage && ctx.evidence.prefix ? ctx.evidence : null;
  const count = boqJoin.length + assemblies.length + (evidence ? 1 : 0);
  if (count === 0) return;

  const wrap = doc.createElement("span");
  wrap.setAttribute("data-panes-middle-diagnostics", "1");
  const toggle = doc.createElement("button");
  toggle.type = "button";
  toggle.className = "spine-subnav-btn";
  toggle.setAttribute("data-panes-middle-diagnostics-toggle", "1");
  toggle.setAttribute("aria-expanded", "false");
  const panel = doc.createElement("div");
  panel.setAttribute("data-panes-middle-diagnostics-panel", "1");
  panel.setAttribute("data-open", "0");
  panel.style.zIndex = "5";
  const paint = () => {
    toggle.textContent = `${tr("Diagnostics")} (${count}) ${panel.getAttribute("data-open") === "1" ? "▴" : "▾"}`;
  };
  toggle.addEventListener("click", () => {
    const open = panel.getAttribute("data-open") === "1";
    panel.setAttribute("data-open", open ? "0" : "1");
    toggle.setAttribute("aria-expanded", open ? "false" : "true");
    paint();
  });
  paint();
  wrap.appendChild(toggle);

  if (boqJoin.length) {
    const joinHost = doc.createElement("div");
    joinHost.dataset.boqJoinHost = "middle";
    paintBoqJoinDiagnostics(joinHost, boqJoin, { document: doc });
    panel.appendChild(joinHost);
  }
  if (assemblies.length) {
    const asmHost = doc.createElement("div");
    asmHost.dataset.pdfBoqHost = "middle";
    for (const row of assemblies) paintPdfBoqAssemblyCard(asmHost, row, doc);
    if (asmHost.childElementCount) panel.appendChild(asmHost);
  }
  if (evidence) {
    paintJourneyEvidence(panel, { document: doc, prefix: evidence.prefix, stage: evidence.stage });
  }
  wrap.appendChild(panel);
  el.appendChild(wrap);
}
