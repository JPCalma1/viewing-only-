/** Existing review's pinned case projection. Never fetches, writes or starts AI. */
import { tr } from "./i18n.js";
import { renderWhyResult } from "./why_result_evidence.js";
import { bindSceneOccurrence, contextStillCurrent, sectionCarry, sectionCarryText } from "./scene_case_binding.js";
import { renderPrototypingBasis, renderSceneReview } from "./prototyping_section_face.js";

function scenePin(item, options) {
  const pin = options.pin || {};
  return {
    prefix: item.context?.key_prefix || pin.prefix || pin.key_prefix || "",
    run: item.context?.run_id || pin.run || pin.run_id || "",
    account: options.account || pin.account || "",
    revision: item.context?.basis_revision || item.context?.source_revision || pin.revision || "",
    firm: options.firm || pin.firm || "",
    case_id: item.case_id || "",
    instance_id: item.identity?.instance_id || "",
  };
}

export function appendLibraryCases(host, library, options = {}) {
  if (library?.version !== 1) return;
  const opened = options.pin || {};
  const binding = options.occurrence
    ? bindSceneOccurrence(options.occurrence, options.mappings || [], {
      prefix: opened.prefix || opened.key_prefix || "",
      run: opened.run || opened.run_id || "",
      account: options.account || opened.account || "",
      revision: opened.revision || opened.basis_revision || "",
      firm: options.firm || opened.firm || "",
    })
    : null;
  if (binding?.status === "ambiguous" || binding?.status === "refused") {
    const note = document.createElement("p");
    note.dataset.sceneBinding = binding.status;
    note.textContent = binding.status === "ambiguous"
      ? tr("This pick matches more than one instance. Choose the exact case. The mark is not identity.")
      : tr("This pick is outside the opened snapshot. It was not applied.");
    host.append(note);
  }
  for (const item of library.cases || []) {
    const live = scenePin(item, options);
    const mine = Boolean(binding && binding.status === "bound" && binding.instance_id === live.instance_id
      && binding.case_id === live.case_id && contextStillCurrent(binding, live));
    const detail = document.createElement("details");
    detail.style.overflowWrap = "anywhere";
    detail.dataset.libraryCase = String(item.case_id || "");
    const summary = document.createElement("summary");
    summary.textContent = `${tr("Engineering case")} · ${item.identity?.instance_id || ""}`;
    detail.append(summary);
    if (mine) {
      const carry = sectionCarry(binding, item.section_basis);
      detail.dataset.interfaceId = carry.interface_id;
      detail.dataset.interfaceStatus = carry.interface_status;
      detail.dataset.geometricCut = carry.geometric_cut;
      detail.dataset.layeredSchematic = carry.layered_schematic;
      detail.dataset.constructionDetail = carry.construction_detail;
      const carryLine = document.createElement("p");
      carryLine.dataset.sectionCarry = "1";
      carryLine.textContent = sectionCarryText(carry);
      detail.append(carryLine);
    }
    renderWhyResult(detail, item, options);
    const sections = item.section_basis && item.section_basis.prototyping_sections;
    if (Array.isArray(sections) && sections.length) {
      renderPrototypingBasis(detail, item.section_basis);
      renderSceneReview(detail, binding, live);
    }
    const develop = document.createElement("button");
    develop.type = "button";
    develop.textContent = tr("Develop method and detail");
    develop.addEventListener("click", async () => {
      develop.disabled = true;
      detail.dataset.methodGenerationPending = "1";
      try {
        const { mountMethodGeneration } = await import("./method_generation_face.js");
        await mountMethodGeneration(detail, item, undefined, mine ? { ...options, sceneBinding: binding } : options);
        develop.remove();
      } catch {
        develop.disabled = false;
        develop.textContent = tr("Retry opening method development");
      } finally {
        delete detail.dataset.methodGenerationPending;
      }
    });
    if (options.methodDevelopment !== false) detail.append(develop);
    const note = document.createElement("p");
    note.textContent = tr("This case records the snapshot basis. It does not grant approval or qualify a reusable precedent.");
    detail.append(note);
    host.append(detail);
  }
  if (library.gaps?.length) {
    const gap = document.createElement("p");
    gap.textContent = `${tr("Engineering case gaps")}: ${library.gaps.join("; ")}`;
    host.append(gap);
  }
}
