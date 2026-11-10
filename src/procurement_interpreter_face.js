/**
 * S9 / S5 — interpreter rows on Procurement.
 * Same GET /v1/decision-space/entries the canvas glance already reads.
 * Accept stays on Decision Space.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { fetchSceneProposals } from "./viewer_climb_propose.js";
import { decisionConfidenceWithBasis } from "./decision_confidence_basis.js";
import { fetchCalibration } from "./calibration_fetch.js";

const LIVE = new Set(["proposed", "open"]);

/**
 * @param {object[]|null|undefined} entries
 * @returns {object[]}
 */
export function liveInterpreterRows(entries) {
  return (Array.isArray(entries) ? entries : []).filter((e) => {
    if (!e || typeof e !== "object") return false;
    if (e.interpreter == null || !String(e.interpreter).trim()) return false;
    const state = String(e.state || "open").toLowerCase();
    return LIVE.has(state);
  });
}

/**
 * @param {HTMLElement} host
 * @param {object[]|null|undefined} entries
 * @param {object|null|undefined} [calibration]
 * @returns {HTMLElement|null}
 */
export function paintInterpreterFace(host, entries, calibration) {
  if (!host) return null;
  host.querySelector("[data-interpreter-face]")?.remove();
  const rows = liveInterpreterRows(entries);
  if (!rows.length) return null;
  const wrap = host.ownerDocument.createElement("div");
  wrap.dataset.interpreterFace = "1";
  wrap.style.cssText = "margin:4px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);";
  for (const entry of rows.slice(0, 5)) {
    const line = host.ownerDocument.createElement("div");
    line.style.cssText =
      "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0;";
    const meta = host.ownerDocument.createElement("span");
    meta.className = "vlink-why";
    meta.textContent = decisionConfidenceWithBasis(entry, calibration);
    line.appendChild(meta);
    line.appendChild(
      pathwayButton(tr("Open this proposal →"), {
        id: "decision_space",
        entry_id: String(entry.entry_id || entry.id || ""),
      }),
    );
    wrap.appendChild(line);
  }
  host.appendChild(wrap);
  return wrap;
}

/**
 * @param {{ host: HTMLElement, getPrefix: () => string, fetchImpl?: typeof fetch }} opts
 */
export function attachInterpreterFace({ host, getPrefix, fetchImpl }) {
  async function refresh() {
    const prefix = String(getPrefix ? getPrefix() : "").trim();
    if (!prefix || !host) {
      host?.querySelector("[data-interpreter-face]")?.remove();
      return;
    }
    const [listed, calibration] = await Promise.all([
      fetchSceneProposals(prefix, { fetchImpl }),
      fetchCalibration(prefix, { fetch: fetchImpl }).catch(() => ({
        kind: "calibration.v1",
        unread: true,
      })),
    ]);
    if (!listed || listed.disabled) {
      host.querySelector("[data-interpreter-face]")?.remove();
      return;
    }
    paintInterpreterFace(host, listed.entries, calibration);
  }
  return { refresh };
}

export default { liveInterpreterRows, paintInterpreterFace, attachInterpreterFace };
