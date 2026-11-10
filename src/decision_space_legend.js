/**
 * Phase 23 W3 — legend decode on Decision Space rows.
 *
 * When a row's description cites a finish/abbreviation code the bid's
 * ``pdf_symbol_legend.csv`` decodes (``LVT-1``, ``P-3``), the decoded meaning
 * rides under the row. No legend, no decode — the row shows nothing extra,
 * never "unknown".
 */

import { tr } from "./i18n.js";
import { fetchDrawingIntel, legendMapOf, legendCodesIn } from "./drawing_intel.js";
import { decisionEntryListTitle } from "./decision_space_duplicate_readings.js";
import { liveOpenBid } from "./live_open_bid.js";

/**
 * The row text the decode matches against: list title + payload prose.
 * @param {object} entry
 * @returns {string}
 */
export function legendCandidateText(entry) {
  const p = (entry && entry.payload) || {};
  const bits = [decisionEntryListTitle(entry)];
  for (const key of ["description", "finish", "spec_template", "statement", "requirement_text"]) {
    const v = String(p[key] || "").trim();
    if (v && !bits.includes(v)) bits.push(v);
  }
  return bits.join(" · ");
}

/**
 * Paint the decoded code(s) under the row. Silent when the bid has no legend
 * or the row names no decoded symbol.
 * @param {HTMLElement} host
 * @param {object} entry
 * @param {{ fetcher?: Function, gatewayJson?: Function, prefix?: string, setStatus?: Function }} [opts]
 */
export async function paintLegendDecode(host, entry, opts = {}) {
  const prefix = String(opts.prefix || "").trim();
  if (!host || !prefix) return null;
  const gw =
    typeof opts.gatewayJson === "function"
      ? opts.gatewayJson
      : typeof opts.fetcher === "function"
        ? async (path) => {
            const r = await opts.fetcher(path);
            if (!r || !r.ok) throw new Error(`HTTP ${r ? r.status : 0}`);
            return r.json();
          }
        : undefined;
  const getOpenBid = typeof opts.getOpenBid === "function" ? opts.getOpenBid : liveOpenBid;
  const intel = await fetchDrawingIntel(prefix, { gatewayJson: gw, getOpenBid });
  if (!host.isConnected) return null;
  const codes = legendCodesIn(legendCandidateText(entry), legendMapOf(intel));
  if (!codes.length) return null;
  const doc = host.ownerDocument || document;
  const line = doc.createElement("div");
  line.className = "vlink-why ds-legend-decode";
  line.dataset.legendDecode = "1";
  const text = `${tr("Legend")}: ${codes.map((c) => `${c.symbol} = ${c.meaning}`).join(" · ")}`;
  line.textContent = text;
  line.title = text;
  host.appendChild(line);
  return line;
}

export default { paintLegendDecode, legendCandidateText };
