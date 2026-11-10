/** Accept an ONM list only when it names the bid that is open. */

import { normalizeBidPrefix } from "./bid_prefix.js";

export function openedOnmFamilies(data, prefix) {
  const claimed = normalizeBidPrefix(data?.key_prefix || "");
  const opened = normalizeBidPrefix(prefix || "");
  if (data?.scope === "project_package") return null;
  if (claimed && claimed !== opened) return null;
  const families = (Array.isArray(data?.families) ? data.families : []).filter(
    (row) => row && row.origin !== "project_package",
  );
  return {
    families,
    reuse: Array.isArray(data?.reuse) ? data.reuse : [],
    evidence: data?.evidence && typeof data.evidence === "object" ? data.evidence : null,
  };
}
