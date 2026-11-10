/**
 * Bid Review + RCD read face — same GET /v1/runtime/state as Platform Command.
 *
 * W2: no face computes its own vacuum counts. This leaf paints state.read
 * (interiors · OCR · vector) and state.places. Missing readiness is the
 * state's note, never invented zeros. Tables stay on the CSVs.
 */

import { tr } from "./i18n.js";
import { fetchRuntimeState } from "./runtime_state_face.js";

export const READ_ATTR = "data-runtime-read";

/** True when GET /v1/runtime/state carried a readiness block. */
export function stateReadPresent(state) {
  return Boolean(state?.read && typeof state.read === "object" && state.read.present);
}

function _metricEntry(state, key) {
  const by = state?.read?.by_metric;
  if (by && typeof by === "object" && Object.prototype.hasOwnProperty.call(by, key)) {
    return by[key];
  }
  return null;
}

/** Metric is on by_metric, or the flat field has a real (non-dash) value. */
export function stateReadMetricSaid(state, key) {
  if (!stateReadPresent(state)) return false;
  if (_metricEntry(state, key)) return true;
  const raw = state.read[key];
  return raw != null && String(raw).trim() !== "" && String(raw).trim() !== "—";
}

/** Numeric value from by_metric or the flat read field. Never invents 0. */
export function stateReadMetricNumber(state, key) {
  if (!stateReadPresent(state)) return null;
  const entry = _metricEntry(state, key);
  const raw = entry && entry.value != null ? entry.value : state.read[key];
  if (raw == null || String(raw).trim() === "" || String(raw).trim() === "—") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function _metric(read, key) {
  const raw = read && read[key];
  const text = String(raw == null ? "" : raw).trim();
  return text || "—";
}

/** One line from the as-of object. Never invents a count. */
export function readPlacesLine(state) {
  if (!state || typeof state !== "object") return "";
  const read = state.read && typeof state.read === "object" ? state.read : null;
  const bits = [];
  if (!read || !read.present) {
    const note = String(read?.note || "").trim();
    bits.push(note || "no bid_document_readiness.csv — Request reprocess writes it");
  } else {
    bits.push(`interiors ${_metric(read, "rcd_interiors_rows")}`);
    bits.push(`OCR ${_metric(read, "ocr_pages")}`);
    bits.push(`vector ${_metric(read, "vector_drawing_pages")}`);
  }
  const placeLine = String(state.line || state.places?.line || "").trim();
  if (placeLine) bits.push(placeLine);
  return bits.join(" · ");
}

export function paintStateRead(host, state, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  let el = host.querySelector(`[${READ_ATTR}]`);
  const line = readPlacesLine(state);
  if (!line) {
    el?.remove();
    return null;
  }
  if (!el) {
    el = doc.createElement("p");
    el.setAttribute(READ_ATTR, "1");
    el.className = "vcat-hint";
    el.style.cssText = "margin:6px 0 8px;font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc)";
    const after = host.querySelector(".vcat-acc-subhead") || host.querySelector(".rcd-vacuum-receipt");
    if (after && after.parentNode === host) after.insertAdjacentElement("afterend", el);
    else host.insertBefore(el, host.firstChild);
  }
  const present = Boolean(state.read && state.read.present);
  el.dataset.runtimeReadPresent = present ? "yes" : "no";
  el.textContent = `${tr("Read:")} ${line}`;
  el.title = tr(
    "Same as-of state every face reads — counts agree with Platform Command. Never invented.",
  );
  return el;
}

export async function mountStateRead(host, opts = {}) {
  if (!host) return null;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix) return null;
  const fetchState = typeof opts.fetchState === "function" ? opts.fetchState : fetchRuntimeState;
  try {
    const state = await fetchState(prefix, { gatewayJson: opts.gatewayJson });
    return paintStateRead(host, state, opts);
  } catch {
    return null;
  }
}
