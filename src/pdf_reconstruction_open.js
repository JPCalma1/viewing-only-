/**
 * PDF reconstruction on the faces that already list a bid.
 * The sentence and the rows come from the open manifest. No product is proposed.
 */

import { tr } from "./i18n.js";

const txt = (v) => String(v ?? "").trim();

function blockOf(manifest) {
  const b = manifest && typeof manifest === "object" ? manifest.pdfReconstruction : null;
  if (!b || typeof b !== "object") return null;
  const rooms = Number(b.rooms) || 0;
  const form = Number(b.form) || 0;
  const formless = Number(b.formless) || 0;
  const fix = Number(b.fix) || 0;
  const slack = Number(b.slack) || 0;
  const sentence = txt(b.sentence);
  const unread = Array.isArray(b.unread) ? b.unread.map(txt).filter(Boolean) : [];
  if (!rooms && !form && !formless && !fix && !slack && !sentence && !unread.length) return null;
  return {
    rooms,
    form,
    formless,
    fix,
    slack,
    sentence,
    unread,
    items: Array.isArray(b.items) ? b.items : [],
    requirements: Array.isArray(b.requirements) ? b.requirements : [],
    wants: Array.isArray(b.wants) ? b.wants : [],
  };
}

export function reconstructionSentence(block) {
  const reading = block && typeof block.sentence === "string" ? block : blockOf(block);
  return reading ? txt(reading.sentence) : "";
}

export function reconstructionBlock(manifest) {
  return blockOf(manifest);
}

export function paintVersionSheetUnread(host, manifest, row = null) {
  const reading = blockOf(manifest);
  const unread = reading ? reading.unread : [];
  const hint =
    typeof row === "string"
      ? row
      : row?.partial
        ? row.retryablePartial
          ? tr("Partial checkpoint saved — reprocess resumes remaining pages.")
          : tr("Unsupported file format in package — export .xls, .skp, or .asm files to read them.")
        : "";
  if (!host || (!unread.length && !hint)) return null;
  const doc = host.ownerDocument || document;
  let line = null;
  if (unread.length) {
    line = doc.createElement("p");
    line.dataset.versionSheetUnread = "1";
    line.textContent = unread.join(" · ");
    host.appendChild(line);
  }
  if (hint) {
    const g = doc.createElement("p");
    g.dataset.versionPartialGuidance = "1";
    g.textContent = hint;
    host.appendChild(g);
    if (!line) line = g;
  }
  return line;
}

function shownProperty(prop, detail) {
  const value = txt(prop?.value);
  const unit = txt(prop?.unit);
  if (!value) return "";
  const shown = unit && !value.toUpperCase().includes(unit.toUpperCase()) ? `${value} ${unit}` : value;
  if (!shown || shown === detail || (detail && detail.includes(shown))) return "";
  if (detail && unit && detail.includes(value) && detail.toUpperCase().includes(unit.toUpperCase())) return "";
  return shown;
}

export function componentTail(item) {
  const detail = txt(item?.detail);
  const parts = [];
  const purpose = txt(item?.purpose);
  const geometry = txt(item?.geometry);
  if (purpose) parts.push(purpose);
  if (geometry && geometry !== detail && !detail.includes(geometry)) parts.push(geometry);
  const roomText = String(item?.room || "");
  for (const name of Array.isArray(item?.interfaces) ? item.interfaces : []) {
    const t = txt(name);
    if (t && !roomText.includes(t) && !parts.includes(t)) parts.push(t);
  }
  for (const prop of Array.isArray(item?.properties) ? item.properties : []) {
    const shown = shownProperty(prop, detail);
    if (shown && shown !== purpose && shown !== geometry && !parts.includes(shown)) parts.push(shown);
  }
  return parts;
}

export function paintReconstructionItems(host, manifest) {
  const items = blockOf(manifest)?.items || [];
  if (!host || !items.length) return null;
  const doc = host.ownerDocument || document;
  const box = doc.createElement("div");
  box.dataset.pdfReconstruction = "1";
  for (const item of items) {
    const line = doc.createElement("p");
    const room = txt(item.room) || tr("unplaced");
    const from = txt(item.from) || tr("unread");
    const ds = line.dataset;
    ds.reconstructionRoom = String(item.room || "");
    ds.reconstructionFrom = String(item.from || "");
    ds.reconstructionRole = String(item.role || "");
    ds.reconstructionIdentity = String(item.identity || "");
    ds.reconstructionPurpose = String(item.purpose || "");
    ds.reconstructionGeometry = String(item.geometry || "");
    ds.reconstructionIntent = String(item.original_intent || "");
    ds.reconstructionPathways = (Array.isArray(item.pathways) ? item.pathways : [])
      .map((r) => txt(r?.circumstance))
      .filter(Boolean)
      .join(" | ");
    let text = tr("{room} · {modality} · From {from}")
      .replace("{room}", room)
      .replace("{modality}", String(item.modality || ""))
      .replace("{from}", from);
    const detail = txt(item.detail);
    if (detail) text = `${text} · ${detail}`;
    const tail = componentTail(item);
    if (tail.length) text = `${text} · ${tail.join(" · ")}`;
    line.textContent = text;
    box.appendChild(line);
  }
  host.appendChild(box);
  return box;
}

export function scheduleMarkProposals(manifest) {
  const items = blockOf(manifest)?.items || [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const mark = txt(item.mark);
    const role = String(item.role || "");
    const identity = txt(item.identity) || `${role}:${mark}`;
    if (!mark || seen.has(identity) || (role !== "wall" && role !== "opening" && role !== "joinery")) continue;
    seen.add(identity);
    out.push({
      mark,
      identity,
      role,
      purpose: String(item.purpose || ""),
      basis: "schedule mark",
      review_status: "needs_human",
      from: String(item.from || ""),
      room: String(item.room || ""),
    });
  }
  return out;
}

function _rcdGroupForParameter(param) {
  const p = txt(param).toLowerCase();
  if (p.includes("clear") || p.includes("height")) return "clearances";
  if (p.includes("grid") || p.includes("bay")) return "grids";
  if (p.includes("datum") || p.includes("ffl") || p.includes("level")) return "datums";
  if (p.includes("layout") || p.includes("typical")) return "typical_layouts";
  return "regulatory_minima";
}

export function reconstructionRcdProposals(manifest) {
  const out = [];
  (blockOf(manifest)?.requirements || []).forEach((rec, idx) => {
    if (!rec || typeof rec !== "object") return;
    const parameter = txt(rec.parameter);
    const value = txt(rec.value);
    if (txt(rec.revision_conflict) || !parameter || !value) return;
    const unit = txt(rec.unit);
    const source = txt(rec.source);
    out.push({
      proposal_id: `REC-REQ-${idx + 1}`,
      rcd_group: _rcdGroupForParameter(parameter),
      parameter,
      value,
      unit,
      statement: txt(rec.say) || [txt(rec.place), `${value}${unit ? ` ${unit}` : ""}`].filter(Boolean).join(" — "),
      source_ref: source,
      rel_path: source,
      confidence: "75",
      engine: "table_grid",
    });
  });
  return out;
}

function _rcdBtn(doc, key, label, focus, onOpenRcd) {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = "luxon-pathway-btn";
  btn.dataset[key] = "1";
  btn.textContent = label;
  btn.addEventListener("click", () => {
    if (typeof onOpenRcd === "function") onOpenRcd();
    try {
      globalThis.window?.eventBus?.publish?.("request:open_panel", { id: "rcd", focus });
    } catch {
      /* best-effort */
    }
  });
  return btn;
}

export function paintReconstructionRequirements(host, manifest, opts = {}) {
  const requirements = blockOf(manifest)?.requirements || [];
  if (!host || !requirements.length) return null;
  const doc = host.ownerDocument || document;
  const box = doc.createElement("div");
  box.dataset.pdfRequirements = "1";
  for (const rec of requirements) {
    const line = doc.createElement("p");
    const source = txt(rec.source);
    const revision = txt(rec.revision);
    const conflict = txt(rec.revision_conflict);
    const applicability = txt(rec.applicability);
    const ds = line.dataset;
    ds.requirementSource = source;
    ds.requirementRevision = revision;
    ds.requirementRevisionConflict = conflict;
    ds.requirementApplicability = applicability;
    ds.requirementParameter = txt(rec.parameter);
    ds.requirementValue = txt(rec.value);
    ds.requirementUnit = txt(rec.unit);
    line.textContent = tr("{say} · revision {revision} · applies {applicability}")
      .replace("{say}", txt(rec.say))
      .replace("{revision}", conflict || revision || tr("unread"))
      .replace("{applicability}", applicability || tr("unread"));
    box.appendChild(line);
  }
  if (reconstructionRcdProposals(manifest).length) {
    box.appendChild(_rcdBtn(doc, "requirementOpenRcd", tr("Review in RCD →"), "requirements", opts.onOpenRcd));
  }
  host.appendChild(box);
  return box;
}

export function paintReconstructionWants(host, manifest) {
  const wants = blockOf(manifest)?.wants || [];
  if (!host || !wants.length) return null;
  const doc = host.ownerDocument || document;
  const box = doc.createElement("div");
  box.dataset.pdfWants = "1";
  for (const want of wants) {
    const line = doc.createElement("p");
    const question = txt(want.question);
    const assumptions = txt(want.assumptions);
    const evidence = txt(want.needed_evidence);
    const owner = txt(want.owner);
    const closure = txt(want.closure) || "open";
    const ds = line.dataset;
    ds.wantQuestion = question;
    ds.wantAssumptions = assumptions;
    ds.wantOptions = txt(want.options);
    ds.wantEvidence = evidence;
    ds.wantOwner = owner;
    ds.wantClosure = closure;
    line.textContent = tr(
      "{question} · assumptions {assumptions} · evidence {evidence} · owner {owner} · {closure}",
    )
      .replace("{question}", question)
      .replace("{assumptions}", assumptions || tr("unread"))
      .replace("{evidence}", evidence || tr("unread"))
      .replace("{owner}", owner || tr("unread"))
      .replace("{closure}", closure);
    box.appendChild(line);
  }
  host.appendChild(box);
  return box;
}

export function paintScheduleMarkProposals(host, manifest, opts = {}) {
  const proposals = scheduleMarkProposals(manifest);
  if (!host || !proposals.length) return null;
  const doc = host.ownerDocument || document;
  const box = doc.createElement("div");
  box.dataset.scheduleMarkProposals = "1";
  for (const proposal of proposals) {
    const line = doc.createElement("p");
    line.dataset.scheduleMark = proposal.mark;
    line.dataset.basis = proposal.basis;
    line.dataset.scheduleIdentity = proposal.identity || "";
    line.dataset.schedulePurpose = proposal.purpose || "";
    let text = tr("{mark} · basis schedule mark · no product proposed").replace("{mark}", proposal.mark);
    if (proposal.purpose) text = `${text} · ${proposal.purpose}`;
    line.textContent = text;
    box.appendChild(line);
  }
  box.appendChild(_rcdBtn(doc, "scheduleOpenRcd", tr("Open schedule marks in RCD →"), "schedule-marks", opts.onOpenRcd));
  host.appendChild(box);
  return box;
}
