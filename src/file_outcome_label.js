import { tr } from "./i18n.js";

const PLATFORM_FILES = new Set([
  "binding.json",
  "binding_audit.jsonl",
  "delta.json",
  "pull_operation.json",
  "pulled_manifest.json",
]);

function filePath(row) {
  for (const value of [row?.name, row?.file_name, row?.rel_path, row?.relPath, row?.path]) {
    const text = String(value || "").trim();
    if (text) return text.replace(/\\/g, "/");
  }
  return "";
}

function fileName(row) {
  return filePath(row).split("/").pop() || "";
}

export function isPlatformOutcome(row) {
  if (String(row?.reason || "").trim().toLowerCase() === "platform_record") return true;
  if (filePath(row).toLowerCase().split("/")[0] === "_return_acks") return true;
  const basename = fileName(row).toLowerCase();
  return (
    basename.startsWith("_") ||
    basename.endsWith(".srcsha") ||
    PLATFORM_FILES.has(basename) ||
    /^step_params_v\d+\.json$/.test(basename)
  );
}

export function fileOutcomeLabel(row) {
  const outcome = String(row?.outcome || "").trim().toLowerCase();
  const reason = String(row?.reason || "").trim().toLowerCase();
  const basename = fileName(row).toLowerCase();
  const progress = String(row?.reason || "").match(/\(\d+(?:\/\d+)?\s+pages?(?:\s+read)?\)/i);

  if (reason.includes("budget_exceeded") || reason.includes("skipped_budget")) {
    const label = tr("Partly read — Process again to finish");
    return progress ? `${label} ${progress[0]}` : label;
  }
  if (outcome === "extracted") {
    if (reason === "cad_mesh") return tr("Extracted — 3D");
    if (["pymupdf", "image_tesseract", "image_vision"].includes(reason)) {
      return tr("Extracted — text");
    }
    if (reason === "boq_lines") return tr("Extracted — BOQ");
    if (reason === "image_no_text") return tr("Read — picture, no text");
    return tr("Extracted");
  }
  if (reason === "cad_not_meshed") {
    return [".dwg", ".dxf"].some((ext) => basename.endsWith(ext))
      ? tr("2D CAD — stored, lines not read yet")
      : tr("3D CAD not read — Process again, or export STEP/IFC");
  }
  if (reason === "xls_not_read") return tr("Save as .xlsx or .csv to read");
  if (reason === "workbook_not_loaded") return tr("Workbook not read yet — Process again");
  if (reason === "reader_unavailable") return tr("Reader not installed on the Process machine");
  if (reason === "no_reader") return tr("Stored — AEP AI does not read this file type");
  if (outcome === "failed" || outcome === "corrupt") {
    return tr("Could not read this file — re-export and upload again");
  }
  if (reason === "skp_not_read" || reason === "asm_not_read" || outcome === "unsupported") {
    return tr("Needs STEP/IFC export");
  }
  return tr("Not read yet");
}
