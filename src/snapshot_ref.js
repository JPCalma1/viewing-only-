/**
 * Absolute snapshot reference helpers — shared by header chips, SOS strip,
 * and waiting-on chrome. Names the open bid snapshot (compute run id).
 */

/**
 * @param {object|null|undefined} bid
 * @returns {string}
 */
export function snapshotIdFromBid(bid) {
  if (!bid || typeof bid !== "object") return "";
  return String(
    bid.version ||
      bid.versionLabel ||
      bid.computeRunId ||
      bid.viewer?.computeRunId ||
      "",
  ).trim();
}

/**
 * Header / strip chip face.
 * @param {object|null|undefined} bid
 * @returns {{ id: string, label: string, hasSnapshot: boolean }}
 */
export function snapshotChipModel(bid) {
  // An unapproved review is open, never a published snapshot (PHASE_40 §4): name it as one.
  const run = /\/_dryrun\/([^/?#]+)\//.exec(String(bid?.manifestUrl || ""))?.[1];
  if (run) return { id: run, label: `Unapproved review · run ${run}`, hasSnapshot: true };
  const id = snapshotIdFromBid(bid);
  if (id) {
    return { id, label: `Snapshot: ${id}`, hasSnapshot: true };
  }
  const hasBid = Boolean(
    String(bid?.project || "").trim() ||
      String(bid?.bid || "").trim() ||
      String(bid?.prefix || bid?.keyPrefix || "").trim(),
  );
  return {
    id: "",
    label: hasBid ? "No snapshot open" : "No snapshot",
    hasSnapshot: false,
  };
}

/**
 * Suffix for SOS / waiting lines so the scored snapshot stays named.
 * @param {object|null|undefined} bid
 * @returns {string}
 */
export function snapshotRefSuffix(bid) {
  const id = snapshotIdFromBid(bid);
  return id ? ` · ▶ ${id}` : "";
}
