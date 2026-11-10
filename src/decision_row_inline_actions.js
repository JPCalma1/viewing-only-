import { decisionActionsFor } from "./decision_actions.js";
import { sourcePullBasename } from "./decision_source_line.js";
import { decisionRecordedStamp } from "./decision_recorded_stamp.js";
import { FFF_FACE_LABEL, readFffFace } from "./fff_face_read.js";
import { tr } from "./i18n.js";

function payloadOf(entry) {
  return entry?.payload && typeof entry.payload === "object" ? entry.payload : {};
}

function textValue(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function basename(value) {
  const raw = String(value || "").trim();
  if (!raw || /^https?:/i.test(raw)) return "";
  const parts = raw.replace(/\\/g, "/").split("/").filter(Boolean);
  const name = parts[parts.length - 1] || "";
  return /^https?:/i.test(name) ? "" : name;
}

function positivePage(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : "";
  }
  const page = String(value ?? "").trim();
  if (!/^\d+$/.test(page) || !Number.isSafeInteger(Number(page)) || Number(page) <= 0) return "";
  return page;
}

function specValue(payload) {
  for (const raw of [payload.spec_template, payload.spec]) {
    if (typeof raw === "string" && raw.trim()) return raw.trim();
  }
  const first = Array.isArray(payload.parameters) ? payload.parameters[0] : null;
  if (!first || typeof first !== "object") return "";
  const parameter = textValue(first.parameter);
  const value = textValue(first.value);
  if (!parameter || !value) return "";
  const unit = textValue(first.unit);
  return `${parameter} ${value}${unit ? ` ${unit}` : ""}`;
}

export function evidenceBasisLine(entry) {
  const payload = payloadOf(entry);
  const parts = [];
  const file = basename(payload.source_file) || sourcePullBasename(entry);
  const page = positivePage(payload.page);
  if (file) parts.push(`${tr("Cited in")} ${file}${page ? ` p.${page}` : ""}`);

  const face = readFffFace(entry);
  const label = face.f ? FFF_FACE_LABEL[face.f] : "";
  if (label) {
    const modality = face.source === "lean"
      ? tr("{f} (lean)").replace("{f}", label)
      : label;
    parts.push(`${tr("Modality")}: ${modality}`);
  }

  const spec = specValue(payload);
  if (spec) parts.push(`${tr("Spec")}: ${spec}`);

  const quantity = payload.quantity_unread === true ? "" : textValue(payload.total_qty);
  if (quantity) {
    const unit = textValue(payload.uom);
    parts.push(`${tr("Qty")}: ${quantity}${unit ? ` ${unit}` : ""}`);
  }

  const warnings = Array.isArray(entry?.blocking_warnings) ? entry.blocking_warnings.length : 0;
  if (warnings) parts.push(`⚠ ${warnings} ${tr("soft-gate warning(s)")}`);

  const recorded = decisionRecordedStamp(entry);
  if (recorded) parts.push(recorded);

  if (!parts.length) return tr("Basis: not available on this row — expand for its source.");
  return `${tr("Basis:")} ${parts.join(" · ")}`;
}

export function paintRowInlineActions(wrap, entry, { hasRole, onAction } = {}) {
  const doc = wrap?.ownerDocument;
  const head = wrap?.querySelector(".po-order-head");
  if (!doc?.createElement || !head || typeof onAction !== "function") return null;
  if (!["open", "proposed"].includes(String(entry?.state || "").toLowerCase())) return null;

  const actions = decisionActionsFor(entry, hasRole).filter((action) =>
    action.id === "validate" || action.id === "reject");
  if (!actions.length) return null;

  const row = doc.createElement("div");
  row.className = "ds-row-actions step-dec-actions";
  row.dataset.dsRowActions = "1";
  for (const action of actions) {
    const button = doc.createElement("button");
    button.className = `step-dec-btn step-dec-btn-${action.cls}`;
    button.type = "button";
    button.textContent = tr(action.label);
    button.dataset.dsInline = action.id;
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      // One transition per row at a time: a rapid Validate→Reject (or a prior
      // ruling apply on the same row) must not post a competing transition.
      const actions = [
        ...wrap.querySelectorAll(
          "[data-ds-inline], [data-precedent-apply], .po-order-detail .step-dec-btn",
        ),
      ];
      for (const control of actions) control.disabled = true;
      try {
        await Promise.resolve(onAction(entry, action));
      } finally {
        for (const control of actions) control.disabled = false;
      }
    });
    row.appendChild(button);
  }
  wrap.insertBefore(row, head.nextSibling);
  return row;
}
