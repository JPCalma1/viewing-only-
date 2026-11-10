/** Tuesday Return dest — this prefix's Bind. I-01 only. */

import { tr } from "./i18n.js";

export const RETURN_DEST_LINE = "Bound to this bid";

export function returnDestFromRail(payload) {
  const pack = payload && typeof payload === "object" ? payload : {};
  const raw = Array.isArray(pack.steps) ? pack.steps : [];
  const ret = raw.find((s) => s && s.id === "return") || {};
  const dest = ret.dest && typeof ret.dest === "object" ? ret.dest : {};
  return {
    site_id: String(dest.site_id || "").trim(),
    drive_id: String(dest.drive_id || "").trim(),
    folder_id: String(dest.folder_id || "").trim(),
    source: String(dest.source || "").trim(),
  };
}

export function paintTuesdayDest(host, payload, opts = {}) {
  const doc = opts.document || host?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const prefix = String(opts.prefix || "").trim();
  let el = null;
  for (const node of doc.querySelectorAll("[data-role='tuesday-return-dest']")) {
    if (node.getAttribute("data-prefix") === prefix) {
      el = node;
      break;
    }
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute("data-role", "tuesday-return-dest");
    el.setAttribute("aria-label", tr(RETURN_DEST_LINE));
    (host || doc.body).appendChild(el);
  }
  el.setAttribute("data-prefix", prefix);
  const dest = returnDestFromRail(payload);
  el.setAttribute("data-dest-site", dest.site_id);
  el.setAttribute("data-dest-drive", dest.drive_id);
  el.setAttribute("data-dest-source", dest.source);
  el.textContent = dest.site_id ? `${tr(RETURN_DEST_LINE)} · ${dest.site_id}` : "";
  return el;
}
