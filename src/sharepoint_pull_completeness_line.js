import { tr } from "./i18n.js";

/** A count the pull did not read. Never render this as 0. */
export const NOT_READ = "not read";

function slot(n) {
  if (n === NOT_READ || n == null || n === "") return tr("not read");
  return String(n);
}

function filesWord(n) {
  if (n === NOT_READ || n == null || n === "") return tr("not read");
  const count = Number(n);
  const word = count === 1 ? tr("file") : tr("files");
  return `${count} ${word}`;
}

/**
 * Bring in receipt. Unread counts stay "not read". A cap says its number.
 * @param {object | null | undefined} raw
 * @returns {string}
 */
export function pullCompletenessLine(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const parts = [
    `${tr("SharePoint")} ${filesWord(c.in_folder)}`,
    `${slot(c.verified)} ${tr("verified in this bid")}`,
  ];
  const unchanged = c.unchanged;
  if (unchanged === NOT_READ || (typeof unchanged === "number" && unchanged > 0)) {
    parts.push(`${slot(unchanged)} ${tr("unchanged with evidence")}`);
  }
  const sizeOnly = c.size_only;
  if (sizeOnly === NOT_READ || (typeof sizeOnly === "number" && sizeOnly > 0)) {
    parts.push(`${slot(sizeOnly)} ${tr("stored without a content hash")}`);
  }
  const kept = c.kept_as_served;
  if (kept === NOT_READ || (typeof kept === "number" && kept > 0)) {
    parts.push(`${slot(kept)} ${tr("kept as served")}`);
  }
  parts.push(`${slot(c.short)} ${tr("short")}`);
  parts.push(`${slot(c.failed)} ${tr("failed")}`);
  const outside = c.unsupported;
  if (outside === NOT_READ || (typeof outside === "number" && outside > 0)) {
    parts.push(`${slot(outside)} ${tr("outside the bound folder")}`);
  }
  const unread = c.unread;
  if (unread === NOT_READ || (typeof unread === "number" && unread > 0)) {
    parts.push(`${slot(unread)} ${tr("left unread")}`);
  }
  const cap = c.capped;
  if (typeof cap === "number" && cap > 0) {
    parts.push(`${tr("capped at")} ${cap}`);
  }
  return parts.join(" · ");
}
