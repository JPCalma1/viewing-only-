import { joinHonesty } from "./join_honesty.js";
import { tr } from "./i18n.js";

/**
 * Source seal face — join asked or basename admitted on Files / Outputs.
 *
 * Server already seals `_bid_manifest.jsonl` at entry (`source_seal.py`).
 * R-6: the face names the join (asked vs admitted). sha256 stays in the
 * title / short digest — never as identity. Never invent a digest.
 *
 * Doctrine: FABLE_PROMPT.md hop 5 · DEFINITION_OF_DONE source_seal close
 */

export const FILES_TABLE_COLSPAN = 7;

export const SOURCE_SEAL_COLUMN = "Seal";

export const SOURCE_SEAL_UNSEALED = "unsealed";

export const SOURCE_SEAL_ABSENT_TITLE =
  "Seal failed open — receipt landed without a hash (not invented). Re-Register if the object is on Spaces.";

export const SOURCE_SEAL_PENDING_TITLE = "Not sealed yet — status is not done.";

/**
 * @param {unknown} hex
 * @returns {string} first 8 hex chars, or ""
 */
export function sourceSealShort(hex) {
  const h = String(hex || "")
    .trim()
    .toLowerCase();
  if (!/^[0-9a-f]{16,}$/.test(h)) return "";
  return h.slice(0, 8);
}

/**
 * @param {{ sha256?: string, checksum?: string, status?: string, supersedes?: { prior_sha256?: string, prior_ts?: string } }|null|undefined} row
 * @returns {{ short: string, label: string, title: string, present: boolean, join: string }}
 */
export function sourceSealView(row) {
  const sha = String(row?.sha256 || row?.checksum || "").trim();
  const short = sourceSealShort(sha);
  const status = String(row?.status || "");
  const prior = row?.supersedes && typeof row.supersedes === "object" ? row.supersedes : null;
  const priorShort = sourceSealShort(prior?.prior_sha256);
  const honesty = joinHonesty(row);
  if (short) {
    let title = sha;
    if (priorShort) {
      title += ` — supersedes ${priorShort}… at ${String(prior?.prior_ts || "").trim() || "prior"}`;
    }
    return { short, label: honesty.label, title, present: true, join: honesty.join };
  }
  if (status === "done") {
    return {
      short: "",
      label: SOURCE_SEAL_UNSEALED,
      title: SOURCE_SEAL_ABSENT_TITLE,
      present: false,
      join: honesty.join,
    };
  }
  return {
    short: "",
    label: "—",
    title: SOURCE_SEAL_PENDING_TITLE,
    present: false,
    join: honesty.join,
  };
}

/**
 * @param {HTMLElement|null} td
 * @param {object|null|undefined} row
 */
export function paintSourceSealCell(td, row) {
  if (!td) return;
  const view = sourceSealView(row);
  td.className = "files-seal-cell";
  td.dataset.sourceSeal = view.present ? "1" : "0";
  td.dataset.join = view.join || "";
  td.textContent = tr(view.label);
  td.title = tr(view.title);
}
