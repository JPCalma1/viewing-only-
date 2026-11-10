/**
 * Parts Bank (This bid) LEED evidence filter.
 *
 * Filters catalogue rows by coverage from ``GET /v1/leed/coverage``:
 *   - met  — every measurable accepted/pending need is ``met`` (no inventing)
 *   - gaps — any need is ``missing`` or ``unknown``
 *
 * Honest empty when the flag is off, no bid, or no material needs yet.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { bidContext } from "./state/stores.js";

export const LEED_FILTER_ALL = "";
export const LEED_FILTER_MET = "met";
export const LEED_FILTER_GAPS = "gaps";

/**
 * @param {{ needs?: Array<{ status?: string }> }} part
 * @returns {boolean}
 */
export function partFullyMet(part) {
  const needs = Array.isArray(part?.needs) ? part.needs : [];
  const measurable = needs.filter((n) => n && n.status && n.status !== "n/a");
  if (!measurable.length) return false;
  return measurable.every((n) => n.status === "met");
}

/**
 * @param {{ needs?: Array<{ status?: string }> }} part
 * @returns {boolean}
 */
export function partHasLeedGaps(part) {
  const needs = Array.isArray(part?.needs) ? part.needs : [];
  return needs.some((n) => n?.status === "missing" || n?.status === "unknown");
}

/**
 * Build id sets from a coverage payload.
 * @param {object|null|undefined} data
 * @returns {{
 *   metIds: Set<string>,
 *   gapIds: Set<string>,
 *   needsSource: string,
 *   materialNeedCount: number,
 *   partCount: number,
 * }}
 */
export function leedFilterSetsFromCoverage(data) {
  const parts = Array.isArray(data?.parts) ? data.parts : [];
  const metIds = new Set();
  const gapIds = new Set();
  for (const p of parts) {
    const pid = String(p?.part_type_id || "").trim();
    if (!pid) continue;
    if (partFullyMet(p)) metIds.add(pid);
    if (partHasLeedGaps(p)) gapIds.add(pid);
  }
  return {
    metIds,
    gapIds,
    needsSource: String(data?.needs_source || "none"),
    materialNeedCount: Number(data?.summary?.material_need_count || 0),
    partCount: Number(data?.summary?.part_count || 0),
  };
}

/**
 * @param {object[]} rows
 * @param {string} mode
 * @param {{ metIds: Set<string>, gapIds: Set<string> }|null} sets
 */
export function filterRowsByLeed(rows, mode, sets) {
  const list = Array.isArray(rows) ? rows : [];
  if (!mode || !sets) return list;
  const idSet = mode === LEED_FILTER_MET ? sets.metIds : mode === LEED_FILTER_GAPS ? sets.gapIds : null;
  if (!idSet) return list;
  return list.filter((r) => idSet.has(String(r?.part_type_id || "").trim()));
}

function _activePrefix() {
  const ctx = bidContext.get?.() || null;
  return String(
    ctx?.prefix || ctx?.keyPrefix || ctx?.key_prefix || ctx?.spacesKeyPrefix || "",
  ).trim();
}

async function _gw(path, getOpenBid = "") {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, {}, { getOpenBid, panel: "leed_parts_filter" });
}

/**
 * @param {{
 *   host: HTMLElement,
 *   onChange?: (mode: string) => void,
 * }} opts
 */
export function mountLeedPartsFilter({ host, onChange }) {
  if (!host) throw new Error("mountLeedPartsFilter: host required");

  let mode = LEED_FILTER_ALL;
  let sets = null;
  let loadState = "idle"; // idle | loading | ready | off | error | no_bid | no_needs
  let detail = "";

  const bar = document.createElement("div");
  bar.className = "components-leed-filter";
  bar.dataset.role = "leed-parts-filter";

  const label = document.createElement("span");
  label.className = "components-leed-filter-label";
  label.textContent = tr("LEED filter");

  const select = document.createElement("select");
  select.className = "components-leed-filter-select";
  select.setAttribute("aria-label", tr("Filter parts by LEED material evidence"));
  for (const [value, text] of [
    [LEED_FILTER_ALL, tr("All parts")],
    [LEED_FILTER_MET, tr("LEED evidence met")],
    [LEED_FILTER_GAPS, tr("LEED gaps (missing / unknown)")],
  ]) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = text;
    select.appendChild(opt);
  }

  const note = document.createElement("div");
  note.className = "components-leed-filter-note";

  const pathways = document.createElement("div");
  pathways.className = "components-leed-filter-pathways";

  bar.append(label, select, note, pathways);
  host.appendChild(bar);

  function _paintNote() {
    pathways.innerHTML = "";
    note.textContent = "";
    if (loadState === "loading") {
      note.textContent = tr("Loading LEED coverage for filter…");
      return;
    }
    if (loadState === "no_bid") {
      note.textContent = tr("Open a published bid to filter by LEED evidence.");
      pathways.appendChild(
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    if (loadState === "off") {
      note.textContent = tr(
        "LEED coverage is not enabled on this gateway — filter unavailable.",
      );
      pathways.appendChild(
        pathwayButton(tr("Open Bid Review →"), { id: "ea", focus: "sustainability" }),
      );
      return;
    }
    if (loadState === "error") {
      note.textContent =
        detail || tr("Could not load LEED coverage. Filter unavailable.");
      pathways.appendChild(
        pathwayButton(tr("Open LEED tab →"), { id: "components", view: "leed" }),
      );
      return;
    }
    if (loadState === "no_needs") {
      note.textContent = tr(
        "No measurable LEED material needs on this bid yet. Accept needs in Bid Review, then return.",
      );
      pathways.appendChild(
        pathwayButton(tr("Open Bid Review →"), { id: "ea", focus: "sustainability" }),
      );
      return;
    }
    if (loadState !== "ready" || !sets) return;

    const source =
      sets.needsSource === "accepted"
        ? tr("Accepted LEED requirements")
        : sets.needsSource === "proposals"
          ? tr("Pending proposals (not yet accepted)")
          : tr("No LEED needs");
    if (mode === LEED_FILTER_MET) {
      note.textContent = `${source} · ${sets.metIds.size} part type${sets.metIds.size === 1 ? "" : "s"} fully met.`;
    } else if (mode === LEED_FILTER_GAPS) {
      note.textContent = `${source} · ${sets.gapIds.size} part type${sets.gapIds.size === 1 ? "" : "s"} with gaps.`;
    } else {
      note.textContent = `${source} · ${sets.partCount} part types in coverage.`;
    }
  }

  function getMode() {
    return mode;
  }

  function getSets() {
    return sets;
  }

  function setMode(next) {
    const v =
      next === LEED_FILTER_MET || next === LEED_FILTER_GAPS ? next : LEED_FILTER_ALL;
    mode = v;
    select.value = v;
    _paintNote();
    try {
      onChange?.(mode);
    } catch {
      /* best-effort */
    }
  }

  select.addEventListener("change", () => {
    setMode(select.value);
  });

  async function refresh() {
    const prefix = _activePrefix();
    if (!prefix) {
      sets = null;
      loadState = "no_bid";
      if (mode !== LEED_FILTER_ALL) setMode(LEED_FILTER_ALL);
      else _paintNote();
      return;
    }
    loadState = "loading";
    _paintNote();
    try {
      const r = await _gw(
        `/v1/leed/coverage?prefix=${encodeURIComponent(prefix)}`,
        _activePrefix,
      );
      if (r.status === 404) {
        sets = null;
        loadState = "off";
        if (mode !== LEED_FILTER_ALL) setMode(LEED_FILTER_ALL);
        else _paintNote();
        return;
      }
      if (!r.ok) {
        sets = null;
        loadState = "error";
        detail = `HTTP ${r.status}`;
        _paintNote();
        return;
      }
      const data = await r.json();
      sets = leedFilterSetsFromCoverage(data);
      if (!sets.materialNeedCount) {
        loadState = "no_needs";
        if (mode !== LEED_FILTER_ALL) setMode(LEED_FILTER_ALL);
        else _paintNote();
        return;
      }
      loadState = "ready";
      _paintNote();
      try {
        onChange?.(mode);
      } catch {
        /* best-effort */
      }
    } catch (e) {
      if (e?.code === "bid_moved") return;
      sets = null;
      loadState = "error";
      detail = String(e?.message || e || "error");
      _paintNote();
    }
  }

  _paintNote();

  return {
    refresh,
    getMode,
    getSets,
    setMode,
    filterRows: (rows) => filterRowsByLeed(rows, mode, sets),
    dispose: () => {
      host.innerHTML = "";
    },
  };
}
