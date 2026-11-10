/**
 * G1 / AE-X3 §5 — per-scene scale badge for the scene picker.
 *
 * The publish manifest now carries `xktBytes` + `productCount` on each
 * `viewer.scenes[]` entry. These pure formatters turn those hints into a
 * compact, human badge ("3.4 MB · 1,204 parts") so a reviewer can tell a
 * heavyweight scene from a light one *before* loading it. Progressive / LOD
 * streaming remains roadmap; this is the cheap, honest signal that ships now.
 */

import { formatDecimal, formatInteger } from "./format.js";

/** Humanise a byte count (binary units). Returns "" for missing/zero/invalid. */
export function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  // Whole numbers for bytes; one decimal below 100, none at/above.
  const text = i === 0 || v >= 100 ? String(Math.round(v)) : formatDecimal(v, 1);
  return `${text} ${units[i]}`;
}

/** Format a non-negative integer with thousands separators; "" when absent. */
export function formatProductCount(value) {
  const n = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${formatInteger(n)} parts`;
}

/**
 * Build the scene-picker scale badge text from a scene entry. Returns "" when
 * the manifest carries neither hint (older publishes), so the caller can skip
 * rendering the badge entirely.
 *
 * @param {{ xktBytes?: string|number, productCount?: string|number } | null} scene
 * @returns {string}
 */
export function formatSceneSizeBadge(scene) {
  if (!scene || typeof scene !== "object") return "";
  const parts = [];
  const size = formatBytes(scene.xktBytes);
  if (size) parts.push(size);
  const products = formatProductCount(scene.productCount);
  if (products) parts.push(products);
  return parts.join(" · ");
}
