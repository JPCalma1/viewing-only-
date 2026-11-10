/**
 * Withdraw Scope counts — how many files each pack would hold on this bid,
 * read before Create (`GET /v1/deliverables/scope-counts`).
 *
 * A PDF-drawings bid has no STEP, so the default `fabrication_package` is
 * empty there. Each Scope option recites its count, and an untouched list
 * moves off an empty scope to the first scope with files. A person's pick is
 * never overridden. An unread scope stays unread — never an invented count.
 */

import { tr } from "./i18n.js";
import { packLabel } from "./reason_words.js";
import { envelopeDxfPresent, issuedFormatLine, readIssuedFormats } from "./issued_format_talk.js";

export { issuedFormatLine, readIssuedFormats };

/** Order a pack is chosen in when the default holds no files. */
export const SCOPE_PREFERENCE = Object.freeze([
  "fabrication_package",
  "factory_transmittal",
  "boq_trade",
  "revision_set",
  "scene_bundle",
  "provenance_bundle",
]);

function _names(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.map((n) => String(n || "").trim()).filter(Boolean);
}

/** @returns {Map<string, { files: number|null, detail: string, names: string[]|null }>} */
export function readScopeCounts(payload) {
  const out = new Map();
  const rows = Array.isArray(payload?.scopes) ? payload.scopes : [];
  for (const row of rows) {
    const scope = String(row?.scope || "").trim();
    if (!scope) continue;
    const raw = row?.files;
    const files = raw == null || !Number.isFinite(Number(raw)) ? null : Math.max(0, Math.trunc(Number(raw)));
    out.set(scope, { files, detail: String(row?.detail || "").trim(), names: _names(row?.names) });
  }
  return out;
}

export function scopeCountLabel(entry) {
  if (!entry) return "";
  if (entry.files == null) return tr("counted when created");
  if (entry.files === 0) return entry.detail ? tr("not ready") : tr("no files on this bid");
  const base = entry.files === 1 ? tr("1 file") : `${entry.files} ${tr("files")}`;
  const names = Array.isArray(entry.names) ? entry.names : [];
  if (!names.length) return base;
  return `${base}: ${names.join(", ")}`;
}

/** What a draft row shows. Blank Spaces keys are not files. */
export function packContentsLabel(contents) {
  if (!Array.isArray(contents)) return "0";
  const names = contents
    .map((c) => String(c?.spaces_key || "").trim().split("/").pop())
    .filter(Boolean);
  return names.length ? names.join(", ") : "0";
}

export function firstScopeWithFiles(counts, except = "", formats = null) {
  if (!counts) return "";
  const skipCsv = envelopeDxfPresent(formats);
  for (const scope of SCOPE_PREFERENCE) {
    if (scope === except) continue;
    if (skipCsv && scope === "boq_trade") continue;
    if ((counts.get(scope)?.files || 0) > 0) return scope;
  }
  return "";
}

/**
 * Recite each option's count; move an untouched list off an empty scope.
 * @returns {boolean} true when the selection moved
 */
export function paintScopeCounts(select, counts) {
  if (!select || !counts?.size) return false;
  for (const opt of select.options) {
    if (opt.dataset.scopeLabel == null) opt.dataset.scopeLabel = opt.textContent;
    const entry = counts.get(opt.value);
    const tail = scopeCountLabel(entry);
    opt.textContent = tail ? `${opt.dataset.scopeLabel} — ${tail}` : opt.dataset.scopeLabel;
    const listed = Array.isArray(entry?.names) ? entry.names.join(", ") : "";
    opt.title = entry?.detail || listed;
  }
  if (select.dataset.scopePicked === "1") return false;
  if ((counts.get(select.value)?.files || 0) > 0) return false;
  const next = firstScopeWithFiles(counts, select.value, counts.formats);
  if (!next) return false;
  select.value = next;
  return true;
}

/**
 * After an empty Create: set Scope to the first scope with files and say so.
 * @returns {string} the sentence, or "" when no other scope has files
 */
export function moveOffEmptyScope(select, counts) {
  const next = firstScopeWithFiles(counts, select?.value || "", counts?.formats);
  if (!next) return "";
  select.value = next;
  return tr("No files for this scope on this bid. {scope} holds {n} — Scope is now set to it. Create draft again.")
    .replace("{scope}", packLabel(next))
    .replace("{n}", scopeCountLabel(counts.get(next)));
}

/**
 * Read and paint. A failed or empty read paints nothing.
 * @param {HTMLSelectElement} select
 * @param {{ prefix: string, gatewayFetchJson: (path: string) => Promise<any>, onMoved?: () => void }} opts
 */
/**
 * Empty Deliverables list. A PDF bid has no STEP pack, so the list must
 * name the scope that has files. A STEP bid keeps the fabrication sentence.
 * @returns {{ line: string, stepHandoff: boolean }}
 */
export function emptyDeliverableGuide(scope, counts) {
  const selected = String(scope || "").trim();
  const fabFiles = counts?.get?.("fabrication_package")?.files;
  const entry = counts?.get?.(selected);
  const named =
    counts &&
    fabFiles === 0 &&
    selected &&
    selected !== "fabrication_package" &&
    entry &&
    entry.files > 0;
  if (named) {
    const names = Array.isArray(entry.names)
      ? entry.names.map((n) => String(n || "").trim()).filter(Boolean)
      : [];
    const listed = names.length ? names.join(", ") : scopeCountLabel(entry);
    return {
      line: tr("Create draft on {scope} above — it copies {listed}. Then Approve.")
        .replace("{scope}", packLabel(selected))
        .replace("{listed}", listed),
      stepHandoff: false,
    };
  }
  return {
    line: tr("Pick a fabrication pack above → Create draft → Approve → Withdraw for STEP signed URLs."),
    stepHandoff: true,
  };
}

/** Sign-out and an empty bid drop the previous bid's file counts. */
export function clearScopeCountPaint(select) {
  if (!select?.options) return;
  select.dataset.scopeCountPrefix = "";
  for (const opt of select.options) {
    if (opt.dataset.scopeLabel != null) opt.textContent = opt.dataset.scopeLabel;
    opt.title = "";
  }
}

export async function mountScopeCounts(select, opts) {
  const prefix = String(opts?.prefix || "").trim();
  if (!select || !prefix) return null;
  // The select is one control. A slower read of the previous bid must not paint.
  select.dataset.scopeCountPrefix = prefix;
  let payload = null;
  try {
    payload = await opts.gatewayFetchJson(`/v1/deliverables/scope-counts?prefix=${encodeURIComponent(prefix)}`);
  } catch {
    return null;
  }
  if (select.dataset.scopeCountPrefix !== prefix || (opts.isCurrent && !opts.isCurrent())) return null;
  const counts = readScopeCounts(payload);
  counts.formats = readIssuedFormats(payload);
  if (!counts.size) return null;
  if (paintScopeCounts(select, counts)) opts.onMoved?.();
  return counts;
}
