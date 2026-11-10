/**
 * Owner STEP decompose reason — closed enum from the publish stamp
 * (viewer.ownerGltf.decomposeReason). Maps to honest operator copy.
 */

import { tr } from "./i18n.js";
import { OCC_DROPLET_REASON } from "./owner_step_occ_honesty.js";

/**
 * @param {unknown} reason
 * @returns {string} human label (empty when ok / blank)
 */
export function formatOwnerStepDecomposeReasonLabel(reason) {
  const r = String(reason || "").trim();
  if (!r || r === "ok") return "";
  switch (r) {
    case "no_assembly_leaves":
      return tr("STEP has no separable parts tree");
    case "too_few_leaf_glbs":
      return tr("Too few part meshes to list");
    case "timeout":
      return tr("Splitting into parts timed out — reprocess");
    case "worker_failed":
      return tr("Splitting into parts failed — reprocess");
    case "no_leaves_json":
      return tr("Splitting into parts left no summary — reprocess");
    case "mint_import_failed":
      return tr(OCC_DROPLET_REASON);
    case "leaf_upload_failed":
      return tr("Parts extracted but canvas upload failed");
    case "unknown":
      return tr("Not split into parts");
    default:
      return tr("Not split into parts");
  }
}

/**
 * Append reason clause to a base “not split” line.
 * @param {string} base
 * @param {unknown} reason
 */
export function withDecomposeReason(base, reason) {
  const label = formatOwnerStepDecomposeReasonLabel(reason);
  const b = String(base || "").trim();
  if (!label) return b;
  if (!b) return label;
  if (b.toLowerCase().includes(label.toLowerCase())) return b;
  return `${b} — ${label}`;
}

/**
 * Honest Process probe — nodes vs tessellated leaves vs uploaded part GLBs.
 * Empty when publish left no counts (older manifests).
 * @param {{
 *   xcafNodeCount?: number,
 *   tessellatedLeafCount?: number,
 *   leafGlbMinted?: number,
 *   leafGlbUploaded?: number,
 * }} [probe]
 * @returns {string}
 */
export function formatOwnerStepDetectLine(probe = {}) {
  const n = (raw) => {
    const v = Number(raw);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  };
  const nodes = n(probe.xcafNodeCount);
  const tess = n(probe.tessellatedLeafCount);
  const minted = n(probe.leafGlbMinted);
  const uploaded = n(probe.leafGlbUploaded);
  if (!nodes && !tess && !minted && !uploaded) return "";
  return tr(
    "Detect: {nodes} XCAF nodes · {tess} tessellated leaves · {uploaded} parts uploaded",
  )
    .replace("{nodes}", String(nodes))
    .replace("{tess}", String(tess))
    .replace("{uploaded}", String(uploaded));
}
