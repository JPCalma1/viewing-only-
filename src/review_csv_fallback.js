/**
 * CSV URL for an opened review when ``viewer.outputArtifacts`` is absent.
 *
 * A document-only manifest lives at
 * ``{prefix}/_dryrun/{run}/_manifests/<id>.json``. The tables sit beside it
 * at ``{prefix}/_dryrun/{run}/_outputs/csv/<file>.csv``. A relative stamp is
 * not an http(s) URL, so the sibling of the opened manifest is the source.
 */

const CSV_BY_KEY = {
  boqLinesCsv: "boq_lines.csv",
  scopeMatrixCsv: "scope_matrix.csv",
  documentControlCsv: "document_control.csv",
  componentsCsv: "components.csv",
  pdfPageIndexCsv: "pdf_page_index.csv",
  planIndexCsv: "plan_index.csv",
  rcdBaselineProposalsCsv: "rcd_baseline_proposals.csv",
};

export function reviewCsvFileName(artifactKey) {
  return CSV_BY_KEY[artifactKey] || "";
}

export function httpArtifactUrl(value) {
  const text = String(value || "").trim();
  return /^https?:\/\//i.test(text) ? text : "";
}

/** Opened manifest URL from ``?manifest=`` or a raw manifest href. */
export function manifestUrlFromOpen(rawManifest, pageHref) {
  const direct = String(rawManifest || "").trim();
  if (direct.includes("/_manifests/")) return direct.split("#")[0];
  const page = String(pageHref || "").trim();
  if (!page) return "";
  try {
    const url = new URL(page, "https://local.invalid/");
    return String(url.searchParams.get("manifest") || "").trim();
  } catch {
    return "";
  }
}

/** ``.../_manifests/file.json`` → ``.../_outputs/csv/<fileName>``. */
export function reviewCsvSiblingUrl(manifestUrl, fileName) {
  const name = String(fileName || "").trim();
  if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) return "";
  const raw = String(manifestUrl || "").trim();
  if (!raw) return "";
  let url;
  try {
    url = new URL(raw, "https://local.invalid/");
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  const marker = "/_manifests/";
  const idx = url.pathname.lastIndexOf(marker);
  if (idx < 0) return "";
  const base = url.pathname.slice(0, idx);
  if (base.split("/").filter(Boolean).length < 3) return "";
  url.pathname = `${base}/_outputs/csv/${name}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

/**
 * The CAD manifest advertises these on every publish. When the writer counted
 * zero rows it wrote no file, and the bucket answers a missing key with 403.
 */
const ROW_COUNT_BY_KEY = {
  boqLinesCsv: "boqLineCount",
  scopeMatrixCsv: "scopeMatrixRowCount",
};

/** True only when ``validation`` names an explicit zero for this table. */
export function writerCountedNoRows(artifactKey, validation) {
  const field = ROW_COUNT_BY_KEY[artifactKey];
  if (!field || !validation || typeof validation !== "object") return false;
  const raw = validation[field];
  if (raw === null || raw === undefined || String(raw).trim() === "") return false;
  return Number(raw) === 0;
}

/**
 * Stamped http(s) artifact, otherwise the CSV beside the opened manifest.
 * Nothing when the manifest's validation counted zero rows for the table.
 * @param {string} artifactKey
 * @param {{ artifacts?: object, rawManifest?: string, pageHref?: string, validation?: object }} [open]
 */
export function resolveReviewOutputUrl(artifactKey, open = {}) {
  if (writerCountedNoRows(artifactKey, open.validation)) return "";
  const artifacts = open.artifacts && typeof open.artifacts === "object" ? open.artifacts : {};
  const stamped = httpArtifactUrl(artifacts[artifactKey]);
  if (stamped) return stamped;
  const fileName = CSV_BY_KEY[artifactKey];
  if (!fileName) return "";
  const manifestUrl = manifestUrlFromOpen(open.rawManifest, open.pageHref);
  return reviewCsvSiblingUrl(manifestUrl, fileName);
}
