/**
 * C-1 / U-3 / C-2 / C-4 — snapshot μ on the rail face.
 * `filename_ready` and `no_snapshot` are honest blocks, never a green cell.
 * A consumed banked assembly names the part · source prefix · basis · as-of.
 * Ready Open names μ · FFF authored · BOQ / parts / RCD¹ — absent stays named.
 */

import { tr } from "./i18n.js";

const FFF_OK = Object.freeze(["form", "formless", "fix"]);
const FFF_LABEL = Object.freeze({
  form: "Form",
  formless: "Formless",
  fix: "Fix",
});

export const FILENAME_READY_REASON = "filename_ready";

export const FILENAME_READY_LINE =
  "Open waits — no snapshot (filename is not ready). Process until μ exists.";

export const NO_SNAPSHOT_REASON = "no_snapshot";

export const NO_SNAPSHOT_LINE = "Process waits — no snapshot (ETL is not done).";

export const UNREADABLE_VERSION_REASON = "unreadable_snapshot_version";

export const UNREADABLE_VERSION_LINE =
  "Open waits — snapshot version cannot be read. Re-Process in Versions.";

export const CONSUME_BANK_LINE =
  "Open consumed a banked assembly — basis and as-of stay on the part. Scope: the bank (coverage of assemblies).";

/**
 * @param {unknown} step
 * @returns {string}
 */
export function consumeBankRow(step) {
  const blob = step && typeof step === "object" ? step : {};
  const rows = Array.isArray(blob.consumed) ? blob.consumed : [];
  const first = rows[0] && typeof rows[0] === "object" ? rows[0] : null;
  if (!first) return null;
  const pid = String(first.part_type_id || "").trim();
  const src = String(first.source_prefix || "").trim();
  const basis = String(first.basis || "").trim();
  const asOf = String(first.as_of || "").trim();
  if (!pid || !src || !basis || !asOf) return null;
  const out = { part_type_id: pid, source_prefix: src, basis, as_of: asOf };
  const rev = String(first.source_revision || "").trim();
  if (rev && rev !== "0") out.source_revision = rev;
  return out;
}

export function consumeBankLine(step) {
  const row = consumeBankRow(step);
  if (!row) return "";
  return `${row.part_type_id} · ${row.source_prefix} · ${row.basis} · ${row.as_of}`;
}

/**
 * @param {string} reason
 * @returns {boolean}
 */
export function isFilenameReady(reason) {
  return String(reason || "").trim().toLowerCase() === FILENAME_READY_REASON;
}

/**
 * @param {string} reason
 * @returns {boolean}
 */
export function isNoSnapshot(reason) {
  return String(reason || "").trim().toLowerCase() === NO_SNAPSHOT_REASON;
}

/**
 * @param {string} reason
 * @returns {boolean}
 */
export function isUnreadableVersion(reason) {
  return String(reason || "").trim().toLowerCase() === UNREADABLE_VERSION_REASON;
}

/**
 * House-order Form · Formless · Fix from the μ write. Fourth F omitted.
 * @param {unknown} step
 * @returns {string[]}
 */
export function fffAuthoredTokens(step) {
  const blob = step && typeof step === "object" ? step : {};
  const raw = blob.fff_authored;
  const tokens = Array.isArray(raw)
    ? raw.map((x) => String(x || "").trim().toLowerCase())
    : String(raw || "")
        .replace(/\s/g, "")
        .split(",");
  const seen = new Set(tokens.filter((t) => FFF_OK.includes(t)));
  return FFF_OK.filter((name) => seen.has(name));
}

/**
 * Ready Open snapshot line. Unread fields stay named. Never invented counts.
 * @param {unknown} step
 * @returns {string}
 */
export function openSnapshotLine(step) {
  const blob = step && typeof step === "object" ? step : {};
  if (String(blob.state || "") !== "ready") return "";
  const richness = blob.richness && typeof blob.richness === "object" ? blob.richness : {};
  const tokens = fffAuthoredTokens(blob);
  const mu = String(blob.as_of || "").trim();
  const clock = String(richness.as_of || "").trim();
  const squeeze = String(richness.rcd || (blob.use_case && blob.use_case.intent) || "").trim();
  if (!mu && !clock && !tokens.length && !squeeze && !richness.fff) return "";
  const bits = [];
  if (mu) bits.push(mu);
  if (clock && clock !== mu) bits.push(`as-of ${clock}`);
  else if (!clock) bits.push(tr("as-of unread"));
  if (tokens.length) {
    for (const name of tokens) bits.push(tr(FFF_LABEL[name]));
  } else {
    bits.push(tr("Form · Formless · Fix not read yet"));
  }
  bits.push(String(richness.boq || "").trim() ? tr("BOQ") : tr("BOQ absent"));
  bits.push(squeeze ? tr("RCD¹") : tr("RCD¹ absent"));
  bits.push(String(richness.parts || "").trim() ? tr("parts") : tr("parts absent"));
  return bits.join(" · ");
}

export default {
  FILENAME_READY_REASON,
  FILENAME_READY_LINE,
  isFilenameReady,
  NO_SNAPSHOT_REASON,
  NO_SNAPSHOT_LINE,
  isNoSnapshot,
  UNREADABLE_VERSION_REASON,
  UNREADABLE_VERSION_LINE,
  isUnreadableVersion,
  CONSUME_BANK_LINE,
  consumeBankRow,
  consumeBankLine,
  fffAuthoredTokens,
  openSnapshotLine,
};
