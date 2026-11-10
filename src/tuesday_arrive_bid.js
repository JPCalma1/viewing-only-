/** Arrive headings name the bid that is open. Unbound keeps the no-bid sentence. */

import { tr } from "./i18n.js";
import { bidLabel } from "./state/stores.js";

export const NO_BID_NAMED = "No bid named yet.";

export function openBidName(read) {
  const value = typeof read === "function" ? read() : bidLabel.get?.();
  return String(value || "").trim();
}

/** The unbound sentence, or the same stem with the open bid in place of the suffix. */
export function arriveHeading(arrive, name) {
  const base = String(arrive || "");
  const named = String(name || "").trim();
  if (!named || !base.endsWith(NO_BID_NAMED)) return tr(base);
  const stem = base.slice(0, -NO_BID_NAMED.length).replace(/\s+$/, "");
  return `${tr(stem)} ${tr("Bid {name}.").replace("{name}", named)}`;
}

export function refreshArriveHeadings(doc, read) {
  const name = openBidName(read);
  if (!doc?.querySelectorAll) return;
  for (const h2 of doc.querySelectorAll("[data-arrive-base]")) {
    const base = h2.getAttribute("data-arrive-base") || "";
    h2.textContent = arriveHeading(base, name);
  }
}
