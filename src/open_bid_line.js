/**
 * One line that names the open bid on Platform Command (PHASE_40 §6 PR 1.4): the same answer the
 * header and the Menu give, from `state/open_snapshot.js`. An unapproved review is named as one
 * ("alpha/bid01 · Unapproved review · run R"); a picked bid with nothing open says so; with no bid
 * the line stays hidden and the bid passport's own "No bid is Open" speaks.
 */
import { tr } from "./i18n.js";
import { OPEN_KINDS, openSnapshot, openSnapshotName } from "./state/open_snapshot.js";

/**
 * Pure: the line's words for a snapshot ("" = hidden).
 * @param {{ kind: string, prefix: string, run: string }} snap
 * @param {string} name  "project/bid"
 */
export function openBidLineText(snap, name) {
  if (!name) return "";
  if (snap?.kind === "review") {
    return tr("Open bid: {bid} · Unapproved review · run {run}").replace("{bid}", name).replace("{run}", snap.run || "?");
  }
  if (OPEN_KINDS.includes(snap?.kind)) {
    return snap.run
      ? tr("Open bid: {bid} · Snapshot: {run}").replace("{bid}", name).replace("{run}", snap.run)
      : tr("Open bid: {bid}").replace("{bid}", name);
  }
  if (snap?.kind === "selected") {
    return tr("Selected bid: {bid} · no snapshot open. Open a version in Versions.").replace("{bid}", name);
  }
  return "";
}

/**
 * Mount the line as the first child of `host`; it follows openSnapshot until disposed.
 * @param {HTMLElement} host
 * @returns {() => void} dispose
 */
export function attachOpenBidLine(host) {
  if (!host) return () => {};
  const doc = host.ownerDocument || document;
  const line = doc.createElement("div");
  line.dataset.openBidLine = "";
  line.className = "vlink-why";
  host.prepend(line);
  const paint = (snap) => {
    const text = openBidLineText(snap, openSnapshotName(snap));
    line.dataset.kind = snap?.kind || "none";
    line.textContent = text;
    line.hidden = !text;
  };
  const off = openSnapshot.subscribe(paint);
  return () => {
    off();
    line.remove();
  };
}
