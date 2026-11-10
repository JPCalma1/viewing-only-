/**
 * ONM Y-tag part_type_id assign — suggestions from published part_index
 * (bid key_prefix) or cross-bid part-corpus. Never invents ids from vendors.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { normalizeBidPrefix } from "./bid_prefix.js";

/**
 * @param {(path: string, init?: RequestInit) => Promise<Response>} gatewayFetch
 * @param {string} keyPrefix
 * @returns {Promise<{id: string, label: string}[]>}
 */
export async function loadPartSuggestions(gatewayFetch, keyPrefix) {
  const kp = normalizeBidPrefix(String(keyPrefix || "").trim().replace(/\/+$/, ""));
  if (kp) {
    const r = await gatewayFetch(
      `/v1/onm/part-suggestions?key_prefix=${encodeURIComponent(kp)}`,
    );
    if (r.ok) {
      const data = await r.json();
      const parts = Array.isArray(data.parts) ? data.parts : [];
      if (parts.length) {
        return parts.map((p) => ({
          id: String(p.part_type_id || "").trim(),
          label: String(p.label || p.part_type_id || "").trim(),
        })).filter((p) => p.id);
      }
    }
  }
  const r2 = await gatewayFetch("/v1/part-corpus?min_bids=1&limit=80");
  if (!r2.ok) return [];
  const data = await r2.json();
  const parts = Array.isArray(data.parts) ? data.parts : [];
  return parts
    .map((p) => ({
      id: String(p.part_type_id || "").trim(),
      label: String(p.label || p.name || p.part_type_id || "").trim(),
    }))
    .filter((p) => p.id);
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.th
 * @param {object} opts.yRow
 * @param {{id: string, label: string}[]} opts.suggestions
 * @param {boolean} opts.canAuthor
 * @param {(tagId: string, partTypeId: string) => void} opts.onPick
 */
export function mountYPartSelect({ th, yRow, suggestions, canAuthor, onPick }) {
  const yLabel = yRow.label || yRow.tag_id;
  th.textContent = "";
  th.appendChild(document.createTextNode(String(yLabel)));
  if (!canAuthor) {
    const part = yRow.part_type_id
      ? ` · part ${yRow.part_type_id}`
      : ` · ${tr("part unassigned")}`;
    th.appendChild(document.createTextNode(part));
    return;
  }
  const sel = document.createElement("select");
  sel.className = "luxon-onm-part-select";
  sel.setAttribute("data-tag", yRow.tag_id || "");
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = suggestions.length
    ? tr("part unassigned")
    : tr("No part_index yet — publish first");
  sel.appendChild(empty);
  const current = String(yRow.part_type_id || "").trim();
  const seen = new Set();
  if (current) {
    const opt = document.createElement("option");
    opt.value = current;
    opt.textContent = current;
    opt.selected = true;
    sel.appendChild(opt);
    seen.add(current);
  }
  for (const s of suggestions) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.label && s.label !== s.id ? `${s.id} — ${s.label}` : s.id;
    if (s.id === current) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.addEventListener("change", () => onPick(yRow.tag_id, sel.value));
  th.appendChild(document.createTextNode(" · "));
  th.appendChild(sel);

  // Point-of-failure pathway: empty suggestions must not be a dead end.
  if (!suggestions.length) {
    const path = document.createElement("div");
    path.className = "luxon-onm-y-empty-path";
    path.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
    path.appendChild(pathwayButton("Open STEP library →", { id: "components" }));
    th.appendChild(path);
  }
}
