/**
 * Issued formats — what this bid can put in a pack, said before Create,
 * and the kind stamped on each file after Return.
 * STEP · CSV · envelope-DXF are minted. DWG/DXF are the person's file.
 */
import { tr } from "./i18n.js";

const KIND = Object.freeze({
  step: "STEP",
  csv: "CSV",
  envelope_dxf: "envelope DXF",
  authored_drawing: "authored DWG/DXF",
});

const KNOWN_DETAIL = new Set([
  "not minted",
  "not in this bid",
  "counted when created — evidence_pack writes the receipt",
  "copied when a supersede change-set names the file",
]);

export function readIssuedFormats(payload) {
  const rows = Array.isArray(payload?.formats) ? payload.formats : [];
  return rows.filter((row) => row && String(row.kind || "").trim());
}

export function envelopeDxfPresent(formats) {
  return (formats || []).some((row) => row?.kind === "envelope_dxf" && row.present);
}

/** One sentence for the Scope hint. Empty when the read had no formats. */
export function issuedFormatLine(formats, _selected) {
  if (!Array.isArray(formats) || !formats.length) return "";
  const bits = formats.map((row) => {
    const kind = tr(KIND[row.kind] || String(row.kind || ""));
    const detail = String(row.detail || "").trim();
    if (row.present) {
      const n = Number.isFinite(Number(row.files)) ? String(row.files) : "";
      const where = KNOWN_DETAIL.has(detail)
        ? tr(detail)
        : tr("in {scope}").replace("{scope}", String(row.scope || ""));
      return `${kind}${n ? ` ${n}` : ""} — ${where}`;
    }
    const absent = KNOWN_DETAIL.has(detail) ? tr(detail) : tr("not minted");
    return `${kind} — ${absent}`;
  });
  return tr("This bid: {line}. A named person Approves before this pack can leave.").replace(
    "{line}",
    bits.join(" · "),
  );
}

/** Kind of one returned file. Empty when the name is not one of the four. */
export function issuedFileKind(name) {
  const base = String(name || "").trim().split("/").pop().toLowerCase();
  if (!base) return "";
  if (base === "form_cut_envelopes.dxf") return tr("minted envelope-DXF");
  if (base.endsWith(".csv")) return tr("minted CSV");
  if (base.endsWith(".step") || base.endsWith(".stp")) return tr("minted STEP");
  if (base.endsWith(".dwg") || base.endsWith(".dxf")) return tr("authored drawing — copied as supplied");
  return "";
}
