import { tr } from "./i18n.js";
import { getSpacesPublicBase } from "./gateway_settings.js";

/**
 * Versions action label — URL match ≠ 3D on canvas (Feedback 4.0).
 * @param {{ isCurrent?: boolean, hasGeometry?: boolean }} opts
 * @returns {string}
 */
export function currentVersionActionLabel(opts = {}) {
  if (!opts.isCurrent) return tr("Open");
  if (opts.hasGeometry) return tr("Loaded");
  return tr("Opened — no 3D");
}

/**
 * Build a public HTTPS URL for a manifest key. We use the operator-
 * configured ``getSpacesPublicBase()`` so the same panel works for the
 * MDCC bucket today and any future Spaces region without code changes.
 */
export function manifestPublicUrl(manifestKey) {
  const base = getSpacesPublicBase();
  return base + "/" + String(manifestKey).replace(/^\/+/, "");
}
