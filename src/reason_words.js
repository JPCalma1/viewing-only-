/**
 * Phase 31 W2 — reason codes speak.
 *
 * Every code that can reach the money path (snapshot skip reasons, process
 * exits, HTTP failures, deliverable scopes) maps to one plain clause plus the
 * fix and its door. The raw code itself belongs behind Diagnostics; an
 * unknown code reads "Stopped for a reason this screen cannot name yet
 * (code)." and gets a **Report this** door.
 *
 * Copy only: no route, gate or storage behaviour moves.
 */
import { tr } from "./i18n.js";

// code → { clause, fix, door, doorLabel }
//   clause — lowercase phrase that can sit in an "({reason})" slot
//   fix    — the one thing to do next (a full sentence)
//   door   — the drawer panel that does it; doorLabel its button
const WORDS = Object.freeze({
  no_ifc_candidates: {
    clause: "the files did not name a model the viewer can build",
    fix: "Bring in the model file, then reprocess the bid.",
    door: "bid_upload",
    doorLabel: "Bring in the model →",
  },
  no_owner_stp: {
    clause: "no owner model file was found",
    fix: "Bring in the model file, then reprocess the bid.",
    door: "bid_upload",
    doorLabel: "Bring in the model →",
  },
  no_cad_files_staged: {
    clause: "no CAD files were staged for this run",
    fix: "Stage the CAD files in the bid package, then reprocess.",
    door: "bid_upload",
    doorLabel: "Bring in bid package →",
  },
  step_extract_failed: {
    clause: "the model file could not be read",
    fix: "Reprocess the bid to retry the read.",
    door: "versions",
    doorLabel: "Request reprocess in Versions →",
  },
  xkt_failures: {
    clause: "the model-to-viewer conversion failed",
    fix: "Reprocess the bid to retry the conversion.",
    door: "versions",
    doorLabel: "Request reprocess in Versions →",
  },
  gltf_upload_failed: {
    clause: "the model upload did not finish",
    fix: "Reprocess the bid to retry the upload.",
    door: "versions",
    doorLabel: "Request reprocess in Versions →",
  },
  leaf_upload_failed: {
    clause: "a part upload did not finish",
    fix: "Reprocess the bid to retry the upload.",
    door: "versions",
    doorLabel: "Request reprocess in Versions →",
  },
  occ_missing: {
    clause: "the geometry tool is missing on the publish runner",
    fix: "The runner needs the geometry tool before reprocess can make a mesh.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  mint_import_failed: {
    clause: "the geometry tool could not start",
    fix: "The runner needs the geometry tool before reprocess can make a mesh.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  decompose_unavailable: {
    clause: "the geometry step was unavailable",
    fix: "The runner needs the geometry tool before reprocess can make a mesh.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  spaces_public_base_unset: {
    clause: "a publishing setting is unset on the gateway",
    fix: "The gateway needs its public link setting before geometry links can publish.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  convert_script_missing: {
    clause: "the conversion script is missing on the runner",
    fix: "The runner needs the conversion script before reprocess can make XKT.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  node_not_on_path: {
    clause: "the conversion tool is not on the runner's path",
    fix: "The runner needs the conversion tool on its path before reprocess can make XKT.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  budget_exceeded: {
    clause: "the run stopped at its spend limit",
    fix: "Approve more budget, then reprocess the bid.",
    door: "manufacturing",
    doorLabel: "Open Platform Command →",
  },
  pull_process: {
    clause: "the pull or process step stopped before it finished",
    fix: "Reprocess the bid in Versions.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  exit_1: {
    clause: "the process stopped before it finished",
    fix: "Reprocess the bid in Versions.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  exit_2: {
    clause: "the process stopped before it finished",
    fix: "Reprocess the bid in Versions.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  FileNotFoundError: {
    clause: "a file the process needed was not found",
    fix: "Reprocess the bid in Versions.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  open_error: {
    clause: "the file could not be opened",
    fix: "Reprocess the bid, or inspect the file in Outputs.",
    door: "outputs",
    doorLabel: "Open Outputs →",
  },
  not_recorded: {
    clause: "the cause is not recorded on this snapshot",
    fix: "Inspect the manifest in Versions.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  http_401: {
    clause: "the sign-in expired",
    fix: "Sign in again, then try once more.",
    door: "chat",
    doorLabel: "Open Chat settings →",
  },
  http_403: {
    clause: "your role cannot do this",
    fix: "Ask an operator or admin to do it, or check your role in Chat settings.",
    door: "chat",
    doorLabel: "Open Chat settings →",
  },
  http_404: {
    clause: "the file is not where this screen looked",
    fix: "Re-Process the bid, or check Spaces CDN/CORS.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
  http_503: {
    clause: "the service is not answering right now",
    fix: "Wait a minute, then try again.",
    door: "versions",
    doorLabel: "Inspect this snapshot in Versions →",
  },
});

// Withdraw scope kinds — the pack names a person picks, in plain words.
const PACK_LABELS = Object.freeze({
  fabrication_package: "Fabrication pack",
  factory_transmittal: "Factory transmittal (China pilot pack)",
  provenance_bundle: "Provenance bundle",
  boq_trade: "BOQ trade pack",
  revision_set: "Published revision",
  scene_bundle: "Viewer scene",
  evidence_pack: "Board pack — pinned evidence",
});

const CODE_TOKEN = /\b([a-z][a-z0-9]*_[a-z0-9_]+|[A-Z][a-zA-Z]+Error|exit_\d+|HTTP\s?\d{3})\b/i;

/**
 * Pull the code out of a raw reason string ("fetch failed: HTTP 404 at …" →
 * "http_404"). Returns the trimmed input (≤60 chars) when no token matches.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeReasonCode(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const http = /\bHTTP\s?(\d{3})\b/i.exec(s);
  if (http) return `http_${http[1]}`;
  const m = CODE_TOKEN.exec(s);
  return (m ? m[1] : s).slice(0, 60);
}

/**
 * The dictionary entry for a code: `{clause, fix, door, doorLabel, code, known}`.
 * Unknown codes get `known: false` and the Report this door.
 * @param {unknown} raw
 */
export function reasonEntry(raw) {
  const code = normalizeReasonCode(raw);
  const hit = WORDS[code];
  if (hit) return { ...hit, code, known: true };
  if (/^http_5\d\d$/.test(code)) return { ...WORDS.http_503, code, known: true };
  if (/^http_\d{3}$/.test(code)) {
    return {
      clause: "the request was refused",
      fix: "Re-Process the bid, or check Spaces CDN/CORS.",
      door: "versions",
      doorLabel: "Inspect this snapshot in Versions →",
      code,
      known: true,
    };
  }
  return { code, known: false };
}

/**
 * Lowercase plain clause for an "({reason})" slot. An unknown code names
 * itself — the reader may need it to report.
 * @param {unknown} raw
 * @returns {string}
 */
export function reasonClause(raw) {
  const e = reasonEntry(raw);
  if (!e.code) return "";
  if (e.known) return tr(e.clause);
  return tr("a reason this screen cannot name yet ({code})").replace("{code}", e.code);
}

/**
 * One full sentence a person can read: what stopped, then the fix.
 * Unknown: *Stopped for a reason this screen cannot name yet (code).*
 * @param {unknown} raw
 * @returns {string}
 */
export function reasonSentence(raw) {
  const e = reasonEntry(raw);
  if (!e.code) return "";
  if (!e.known) {
    return tr("Stopped for a reason this screen cannot name yet ({code}).").replace("{code}", e.code);
  }
  return `${tr("Stopped")} — ${tr(e.clause)}. ${tr(e.fix)}`;
}

/**
 * The fix's door. Unknown codes get **Report this** → Platform Command, with
 * `report: true` so the caller posts the card to the viewer-failures feed.
 * @param {unknown} raw
 * @returns {{id: string, label: string, report: boolean}|null}
 */
export function reasonDoor(raw) {
  const e = reasonEntry(raw);
  if (!e.code) return null;
  if (!e.known) return { id: "manufacturing", label: tr("Report this →"), report: true };
  return { id: e.door, label: tr(e.doorLabel), report: false };
}

/**
 * Plain name for a Withdraw scope kind. Unknown scopes stay honest.
 * @param {unknown} scope
 * @returns {string}
 */
export function packLabel(scope) {
  const key = String(scope || "").trim();
  const label = PACK_LABELS[key];
  return label ? tr(label) : tr("Deliverable pack");
}
