/** Prototyping-section review. Reading this does not generate or approve. */
import { pathwayButton } from "./pathway_button.js";
import { selectPrototypingCandidate } from "./prototyping_section_selection.js";
import { tr } from "./i18n.js";

const NS = "http://www.w3.org/2000/svg";

function text(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= -10000 && number <= 10000 ? number : null;
}

function mmLabel(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(Math.round(number * 10000) / 10000) : null;
}

export function detailAccepted(detail, participants) {
  if (!detail || detail.representation !== "schematic" || detail.not_model_cut !== true || detail.not_construction_detail !== true) return false;
  if (!Array.isArray(detail.elements) || !detail.elements.length) return false;
  const allowed = new Set(participants);
  return detail.elements.every((element) => {
    if (!element || !["polyline", "point", "dimension"].includes(element.type)) return false;
    if (!allowed.has(String(element.participant_id || ""))) return false;
    if (!Array.isArray(element.points) || !element.points.length) return false;
    return element.points.every((point) => Array.isArray(point) && point.length === 2 && finite(point[0]) != null && finite(point[1]) != null);
  });
}

function sectionBox(parent) {
  const section = document.createElement("section");
  section.style.overflowWrap = "anywhere";
  section.style.maxWidth = "100%";
  parent.append(section);
  return section;
}

export function renderPrototypingBasis(host, sectionBasis) {
  const rows = Array.isArray(sectionBasis?.prototyping_sections) ? sectionBasis.prototyping_sections : [];
  if (!rows.length) return;
  const section = sectionBox(host);
  section.dataset.prototypingSection = "basis";
  for (const row of rows) {
    text(section, "h5", tr("Prototyping section"));
    text(section, "p", `${tr("Interface question")}: ${row.question || tr("Not recorded")}`);
    for (const person of Array.isArray(row.participants) ? row.participants : []) {
      const role = person.fff_role || "unknown";
      const volume = person.volumetric_object && typeof person.volumetric_object === "object"
        ? person.volumetric_object
        : null;
      const unsourced = Boolean(volume && volume.sourced === false);
      const faceRows = unsourced
        ? []
        : (Array.isArray(volume?.faces) ? volume.faces : (volume ? [] : (Array.isArray(person.faces) ? person.faces : [])));
      const faces = faceRows
        .map((face) => [face?.name, face?.zone].filter(Boolean).join(" / "))
        .filter(Boolean)
        .join(", ");
      const unsourcedNote = unsourced ? ` ${tr("0 faces (unsourced)")}` : "";
      const properties = (Array.isArray(person.properties) ? person.properties : [])
        .map((item) => [item?.name, item?.value, item?.unit].filter((part) => part != null && part !== "").join(" "))
        .filter(Boolean)
        .join("; ");
      text(section, "p", `${person.occurrence_id || tr("Not recorded")}: ${role}${faces ? ` · ${faces}` : ""}${unsourcedNote}${properties ? ` · ${properties}` : ""}`);
    }
    const unresolved = Array.isArray(row.unresolved_inputs) ? row.unresolved_inputs : [];
    text(section, "p", unresolved.length ? `${tr("Unresolved")}: ${unresolved.join(", ")}` : tr("No unresolved input was named."));
    const twoCut = row.volume_cut && typeof row.volume_cut === "object"
      ? row.volume_cut
      : (row.two_volume_section_cut && typeof row.two_volume_section_cut === "object"
        ? row.two_volume_section_cut
        : null);
    if (twoCut) {
      text(section, "p", twoCut.cuts_two_volumes === true ? tr("cuts two volumes") : tr("section cut unresolved"));
      for (const vol of Array.isArray(twoCut.cut_volumes) ? twoCut.cut_volumes : []) {
        const centroid = Array.isArray(vol?.position?.centroid_mm) ? vol.position.centroid_mm.map(mmLabel) : [];
        const width = mmLabel(vol?.size?.width_mm);
        const height = mmLabel(vol?.size?.height_mm);
        if (centroid.length === 3 && centroid.every((part) => part != null) && width != null && height != null) {
          const id = vol.occurrence_id || tr("Not recorded");
          text(section, "p", `${tr("Cut position")} ${id}: ${centroid.join(", ")} mm`);
          text(section, "p", `${tr("Cut size")} ${id}: ${width} x ${height} mm`);
        }
      }
    }
    const cut = row.section_orientation && row.section_orientation.cut_plane;
    text(section, "p", cut
      ? `${tr("Geometric model cut recorded")}${cut.plane_id ? `: ${cut.plane_id}` : ""}. ${tr("It is not this schematic.")}`
      : tr("Geometric model cut not recorded."));
    text(section, "p", tr("This section does not verify structural, fire, or acoustic performance."));
  }
}

export function renderSceneReview(host, binding, live = {}) {
  const line = text(host, "p", "");
  line.dataset.sceneReview = "document";
  line.style.overflowWrap = "anywhere";
  const bound = Boolean(binding && binding.status === "bound" && binding.instance_id && binding.instance_id === live.instance_id
    && binding.case_id === live.case_id);
  if (bound) {
    line.dataset.sceneReview = "scene";
    line.textContent = `${tr("Spatial context")}: ${binding.instance_id}. ${tr("Coordinates")} ${binding.coordinates || tr("Unknown")}. ${tr("Geometry")} ${binding.geometry || tr("Unknown")}. ${tr("The mark was not used as identity.")}`;
    return;
  }
  const reason = binding && binding.reason ? binding.reason : "scene_mapping_not_supplied";
  line.textContent = `${tr("Document review.")} ${tr("Scene mapping is missing:")} ${reason}.`;
}

export function renderJunctionDiagram(host, detail, participants) {
  const caption = text(host, "p", "");
  caption.dataset.junctionDiagram = "unavailable";
  if (!detailAccepted(detail, participants)) {
    caption.textContent = tr("Junction diagram unavailable. The typed schematic was not valid.");
    return;
  }
  caption.dataset.junctionDiagram = "schematic";
  caption.textContent = tr("Schematic proposal. Not a geometric model cut. Not an issued construction detail.");
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const element of detail.elements) {
    for (const point of element.points) {
      minX = Math.min(minX, point[0]);
      minY = Math.min(minY, point[1]);
      maxX = Math.max(maxX, point[0]);
      maxY = Math.max(maxY, point[1]);
    }
  }
  const pad = 18;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `${minX - pad} ${minY - pad} ${Math.max(1, maxX - minX) + pad * 2} ${Math.max(1, maxY - minY) + pad * 2}`);
  svg.setAttribute("role", "img");
  svg.style.width = "100%";
  svg.style.maxWidth = "100%";
  svg.style.height = "auto";
  svg.style.display = "block";
  const title = document.createElementNS(NS, "title");
  title.textContent = tr("Schematic junction. Not for construction.");
  svg.append(title);
  detail.elements.forEach((element, index) => {
    if (element.type === "point") {
      const mark = document.createElementNS(NS, "circle");
      mark.setAttribute("cx", String(element.points[0][0]));
      mark.setAttribute("cy", String(element.points[0][1]));
      mark.setAttribute("r", "3");
      mark.setAttribute("fill", "#222");
      svg.append(mark);
      return;
    }
    if (element.type === "dimension") {
      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", String(element.points[0][0]));
      label.setAttribute("y", String(element.points[1][1] - 2));
      label.setAttribute("font-size", "8");
      const value = element.value == null ? tr("Unknown") : `${element.value} ${element.unit || ""}`.trim();
      label.textContent = `${element.participant_id} ${value} (${element.basis || tr("Unknown")})`;
      svg.append(label);
      if (element.citation) text(host, "p", `${tr("Citation")}: ${element.participant_id} ${element.citation}`);
      if (element.basis === "proposal") text(host, "p", `${tr("Proposed detail")}: ${element.participant_id} ${value}`);
      return;
    }
    const shape = document.createElementNS(NS, "polyline");
    shape.setAttribute("points", element.points.map((point) => `${point[0]},${point[1]}`).join(" "));
    shape.setAttribute("fill", element.kind === "seal" ? "none" : ["#dce6ef", "#eee1cd", "#d8e6da"][index % 3]);
    shape.setAttribute("stroke", element.kind === "seal" ? "#0b6e4f" : "#222");
    shape.setAttribute("stroke-width", element.kind === "seal" ? "2" : "1");
    svg.append(shape);
  });
  host.append(svg);
}

export function renderConnectionReview(host, data, options = {}) {
  const development = data && data.development;
  const candidates = Array.isArray(development?.candidates) ? development.candidates : [];
  const alternatives = candidates.filter((row) => row && row.kind === "connection_build_up");
  if (!alternatives.length) return;
  const section = sectionBox(host);
  section.dataset.prototypingSection = "alternatives";
  text(section, "h5", tr("Connection alternatives"));
  const tradeoff = development.comparison && development.comparison.tradeoff;
  if (tradeoff) text(section, "p", `${tr("Tradeoff")}: ${tradeoff}`);
  for (const row of alternatives) {
    const block = sectionBox(section);
    block.dataset.connectionAlternative = row.candidate_id || "";
    const state = row.rejected ? tr("Rejected") : tr("Retained");
    text(block, "p", `${row.candidate_id || ""} — ${state}`);
    text(block, "p", `${tr("Fixing")}: ${row.fixing?.arrangement || tr("Not recorded")}`);
    text(block, "p", `${tr("Joint path")}: ${row.seal_path?.material || tr("Not recorded")}`);
    text(block, "p", `${tr("Access")}: ${row.access || tr("Not recorded")}`);
    text(block, "p", `${tr("Inspection")}: ${(Array.isArray(row.inspection) ? row.inspection : []).join(" ") || tr("Not recorded")}`);
    const participants = Array.isArray(row.component_ids) ? row.component_ids : [];
    renderJunctionDiagram(block, row.detail, participants);
    const checks = Array.isArray(row.checks) ? row.checks : [];
    for (const check of checks) text(block, "p", `${check.check_id || ""} ${check.status || ""} ${check.reason || ""}`.trim());
    const unresolved = Array.isArray(row.unresolved) ? row.unresolved : [];
    text(block, "p", unresolved.length ? `${tr("Unresolved")}: ${unresolved.join(" ")}` : tr("No unresolved input was named."));
    const prefix = options.context?.key_prefix || options.pin?.prefix || options.pin?.key_prefix || data.context?.key_prefix || "";
    const entryId = data.entry_id || options.entryId || "";
    if (!row.rejected && prefix && entryId) {
      const button = text(block, "button", tr("Select this connection"));
      button.type = "button";
      button.dataset.connectionSelect = row.candidate_id || "";
      button.addEventListener("click", async () => {
        button.disabled = true;
        const status = text(block, "p", tr("Saving the selected connection…"));
        try {
          const select = options.selectCandidate || selectPrototypingCandidate;
          await select({ prefix, entryId, candidateId: row.candidate_id });
          status.textContent = tr("Selected. Validate this connection in Decision Space. It is not approved.");
        } catch (error) {
          status.textContent = String(error && error.message ? error.message : error);
        } finally {
          button.disabled = false;
        }
      });
    }
  }
  text(section, "p", tr("Select a retained connection, then validate it in Decision Space. Selection does not approve it."));
  text(section, "p", tr("This section does not verify structural, fire, or acoustic performance."));
  const prefix = options.context?.key_prefix || options.pin?.prefix || options.pin?.key_prefix || data.context?.key_prefix || "";
  const run = options.context?.run_id || options.pin?.run || options.pin?.run_id || data.context?.run_id || "";
  if (prefix && run && data.entry_id) {
    section.append(pathwayButton("Open this prototyping section in Decision Space", {
      id: "decision_space", prefix, run, entry_id: data.entry_id,
      case_id: options.pin?.case_id || data.case_id || "",
      instance_id: options.pin?.instance_id || "",
    }));
    return;
  }
  text(section, "p", tr("Open Versions to reach Decision Space for this proposal."));
  section.append(pathwayButton("Open Versions", { id: "versions", prefix, run }));
}
