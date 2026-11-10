/**
 * NS-221. Per-key as-built states. A receipt alone is never "signed as built".
 * The page opt-in is off unless ?as_built_overlay=1, localStorage, or
 * window.__LUXON_AS_BUILT_OVERLAY. Off leaves the pick's as-built line as it is.
 */

import { tr } from "../i18n.js";

const ON = new Set(["1", "true", "yes", "on"]);
const DIMENSION = /^[A-Za-z0-9. ]{1,40}$/;

function flagOn(raw) {
  return ON.has(String(raw ?? "").trim().toLowerCase());
}

function asBuiltOverlayEnabled(search) {
  try {
    if (typeof window !== "undefined" && flagOn(window.__LUXON_AS_BUILT_OVERLAY)) return true;
    const params = new URLSearchParams(
      search != null ? String(search) : (typeof window !== "undefined" ? window.location?.search || "" : ""),
    );
    if (flagOn(params.get("as_built_overlay"))) return true;
    if (typeof window !== "undefined") return flagOn(window.localStorage?.getItem("luxon.as_built_overlay"));
  } catch {
    return false;
  }
  return false;
}

export function asBuiltState(row) {
  if (!row || typeof row !== "object") return "not yet";
  const status = String(row.status || "").trim().toLowerCase();
  if (status === "unread") return "unread";
  const kind = String(row.kind || "").trim();
  const pivot = String(row.pivot || "").trim();
  if (kind === "as_built_deviation" || status === "deviation") return "deviation";
  if (kind === "receipt") return "received, unsigned";
  if (pivot === "as_built_signed" || (kind === "outcome" && status === "signed")) return "signed as built";
  if (status === "received") return "received, unsigned";
  return "not yet";
}

export function paintAsBuiltOverlay(host, rows, opts = {}) {
  if (!host || !Array.isArray(rows)) return null;
  const doc = opts.document || host.ownerDocument || document;
  const el = doc.createElement("div");
  el.setAttribute("data-as-built-overlay", "1");
  for (const row of rows) {
    const key = String(row?.component_key || row?.componentKey || "").trim();
    if (!key) continue;
    const state = asBuiltState(row);
    const line = doc.createElement("div");
    line.dataset.asBuiltKey = key;
    line.dataset.asBuiltState = state;
    line.textContent = `${tr(state)} ${key}`;
    const dimension = String(row?.dimension || "").trim();
    if (row?.kind === "site_measurement" && DIMENSION.test(dimension)) {
      const note = doc.createElement("span");
      note.dataset.asBuiltDimension = dimension;
      note.textContent = dimension;
      line.appendChild(note);
    }
    el.appendChild(line);
  }
  host.appendChild(el);
  return el;
}

export function paintAsBuiltOverlayIfEnabled(host, rows, opts = {}) {
  if (!asBuiltOverlayEnabled(opts.search)) return null;
  if (!Array.isArray(rows)) return null;
  return paintAsBuiltOverlay(host, rows, opts);
}
