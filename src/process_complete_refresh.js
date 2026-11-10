/**
 * After Process writes real extract CSVs, open panels refetch.
 *
 * RCD¹ reads rcd_baseline_proposals.csv; STEP library / types bank read
 * part_index (`bindPartsBankHydrateOnOpen` re-fetches loop_context on this
 * pulse). Vendor catalog refetches declared products (never minted from the
 * bid CSV). Soft gate — never auto-Approve, never invent row counts.
 */

export const PROCESS_EXTRACT_SOURCE = "process_extract";

/**
 * Name extract CSVs the droplet already counted. Missing glance → "".
 * Never invents a row count.
 * @param {object|null|undefined} glance
 * @returns {string}
 */
export function processExtractWrittenLine(glance) {
  if (!glance || typeof glance !== "object" || !glance.present) return "";
  const bits = [];
  const add = (key, name) => {
    if (typeof glance[key] === "number") bits.push(`${name} (${glance[key]})`);
  };
  add("rcd_baseline_proposal_rows", "rcd_baseline_proposals.csv");
  add("boq_lines_rows", "boq_lines.csv");
  add("part_index_rows", "part_index.csv");
  if (!bits.length) return "";
  return `Wrote ${bits.join(" · ")}.`;
}

/**
 * @param {{ publish?: Function }|null|undefined} bus
 * @param {{ prefix?: string }} [opts]
 * @returns {boolean}
 */
export function announceProcessExtract(bus, opts = {}) {
  if (!bus || typeof bus.publish !== "function") return false;
  const prefix = String(opts.prefix || "").trim();
  bus.publish("ingest:row_added", {
    rowId: prefix ? `process:${prefix}` : "process",
    source: PROCESS_EXTRACT_SOURCE,
    prefix,
  });
  return true;
}
