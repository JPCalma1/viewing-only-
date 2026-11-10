/**
 * N3 — paint OCC · ifcopenshell · ezdxf presence on Versions.
 * Unknown stays quiet. OCC missing recites the licensed STEP sentence.
 */

import { tr } from "./i18n.js";

export const STEP_OCC_MISSING_LINE = "STEP: OCC missing → flat reader";

/**
 * @param {{ occ?: boolean|null, ifcopenshell?: boolean|null, ezdxf?: boolean|null }|null|undefined} caps
 * @returns {"unknown"|"named"}
 */
export function cadExtractFlagsKind(caps) {
  if (!caps) return "unknown";
  if (caps.occ == null && caps.ifcopenshell == null && caps.ezdxf == null) {
    return "unknown";
  }
  return "named";
}

/**
 * @param {{ occ?: boolean|null, ifcopenshell?: boolean|null, ezdxf?: boolean|null }|null|undefined} caps
 * @returns {string}
 */
export function cadExtractFlagsText(caps) {
  if (cadExtractFlagsKind(caps) === "unknown") return "";
  const bit = (v) => (v === true ? "yes" : v === false ? "no" : "unknown");
  const parts = [
    `OCC ${bit(caps.occ)}`,
    `ifcopenshell ${bit(caps.ifcopenshell)}`,
    `ezdxf ${bit(caps.ezdxf)}`,
  ];
  if (caps.occ === false) parts.unshift(tr(STEP_OCC_MISSING_LINE));
  return parts.join(" · ");
}

/**
 * @param {HTMLElement|null|undefined} host
 * @param {{ occ?: boolean|null, ifcopenshell?: boolean|null, ezdxf?: boolean|null }|null|undefined} caps
 * @param {{ document?: Document }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintCadExtractFlags(host, caps, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const prev = host.querySelector?.("[data-cad-extract]");
  if (cadExtractFlagsKind(caps) === "unknown") {
    if (prev) prev.remove();
    return null;
  }
  const el = prev || doc.createElement("p");
  el.dataset.cadExtract = "1";
  el.dataset.cadOcc = caps.occ === true ? "1" : caps.occ === false ? "0" : "";
  el.dataset.cadIfcopenshell = caps.ifcopenshell === true ? "1" : caps.ifcopenshell === false ? "0" : "";
  el.dataset.cadEzdxf = caps.ezdxf === true ? "1" : caps.ezdxf === false ? "0" : "";
  el.style.cssText =
    "margin:4px 0 0;font-size:var(--lux-fs-xs, 0.8rem);color:#9aa1ad;font-weight:600;line-height:1.35";
  el.textContent = cadExtractFlagsText(caps);
  if (!prev) host.appendChild(el);
  return el;
}

export default {
  STEP_OCC_MISSING_LINE,
  cadExtractFlagsKind,
  cadExtractFlagsText,
  paintCadExtractFlags,
};
