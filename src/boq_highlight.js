/**
 * AE-S2 (G3): wire BOQ-row clicks to a 3D highlight on the matching
 * IFC GlobalId.
 *
 * The raw `boq_lines.csv` does not always carry `ifc_global_id`; that
 * column is the scope matrix's product. To get a click-to-highlight
 * round-trip on populated AND empty bids we resolve the GlobalId via
 * the scope matrix preview rows (already fetched by main.js for the
 * Scope table). When the scope rows are not yet loaded we fall back to
 * any `ifc_global_id` column that lives directly on the BOQ row -- the
 * pre-AE-S2 behaviour `wireRowHighlightForColumn` provides.
 *
 * Pure helpers are exported so a future Vitest harness can freeze the
 * join shape without spinning up the full viewer.
 */

/** Normalise IFC GlobalId casing for indexing (uppercase, trimmed). */
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";

export function normalizeGlobalId(value) {
  return String(value ?? "").trim().toUpperCase();
}

/**
 * Build a Map<boq_line_id, ifc_global_id> from scope_matrix rows. Only
 * primary candidate rows with a non-empty `ifc_global_id` contribute,
 * so an empty bid (no IFC) yields an empty map and the click handler
 * remains a no-op rather than highlighting the wrong entity.
 *
 * @param {Array<Record<string, string>>} scopeRows
 * @returns {Map<string, string>}
 */
export function buildBoqIfcLookup(scopeRows) {
  const lookup = new Map();
  if (!Array.isArray(scopeRows)) return lookup;
  for (const row of scopeRows) {
    if (!row || typeof row !== "object") continue;
    const isPrimary = String(row.is_primary_candidate || "").trim().toLowerCase();
    if (isPrimary && isPrimary !== "true" && isPrimary !== "1") continue;
    const boqId = String(row.boq_line_id || "").trim();
    const gid = String(row.ifc_global_id || "").trim();
    if (!boqId || !gid) continue;
    if (!lookup.has(boqId)) {
      lookup.set(boqId, gid);
    }
  }
  return lookup;
}

/**
 * Resolve the IFC GlobalId for one BOQ row, given the lookup and a
 * fallback `ifc_global_id` value pulled straight from the BOQ row's
 * own column (when present).
 *
 * @param {string} boqLineId
 * @param {Map<string, string>} lookup
 * @param {string} [directIfcGlobalId]
 * @returns {string}
 */
export function resolveIfcGlobalIdForBoq(boqLineId, lookup, directIfcGlobalId = "") {
  const direct = String(directIfcGlobalId || "").trim();
  if (direct) return direct;
  const key = String(boqLineId || "").trim();
  if (!key || !lookup) return "";
  return String(lookup.get(key) || "");
}

/**
 * Reverse of {@link buildBoqIfcLookup}: index scope rows by IFC GlobalId so a
 * 3D pick can light up the BOQ line(s) that claim the picked entity. Raw
 * `boq_lines.csv` rarely carries `ifc_global_id`, so this scope-matrix join is
 * the only way to reverse-link a pick back to the commercial line.
 *
 * Keys are normalised GlobalIds; one entity can back several BOQ lines (e.g. a
 * wall split across packages), so values are arrays in first-seen order. Only
 * primary candidates with both ids contribute, so an empty bid yields an empty
 * map and the pick handler stays a no-op.
 *
 * @param {Array<Record<string, string>>} scopeRows
 * @returns {Map<string, string[]>}
 */
export function buildIfcBoqReverseLookup(scopeRows) {
  const lookup = new Map();
  if (!Array.isArray(scopeRows)) return lookup;
  for (const row of scopeRows) {
    if (!row || typeof row !== "object") continue;
    const isPrimary = String(row.is_primary_candidate || "").trim().toLowerCase();
    if (isPrimary && isPrimary !== "true" && isPrimary !== "1") continue;
    const gid = normalizeGlobalId(row.ifc_global_id);
    const boqId = String(row.boq_line_id || "").trim();
    if (!gid || !boqId) continue;
    const list = lookup.get(gid) || [];
    if (!list.includes(boqId)) {
      list.push(boqId);
      lookup.set(gid, list);
    }
  }
  return lookup;
}

/**
 * Resolve the BOQ line id(s) a picked IFC GlobalId maps to. Returns `[]` when
 * the entity is not claimed by any scope row, so the caller leaves the BOQ
 * table untouched rather than guessing.
 *
 * @param {string} globalId
 * @param {Map<string, string[]>} reverseLookup
 * @returns {string[]}
 */
export function resolveBoqLineIdsForIfc(globalId, reverseLookup) {
  const key = normalizeGlobalId(globalId);
  if (!key || !reverseLookup) return [];
  const hit = reverseLookup.get(key);
  return Array.isArray(hit) ? hit.slice() : [];
}

/**
 * Summarise the BOQ-unmatched governance signal from a publish manifest's
 * `validation` block for a Run Governance pill. Tolerates string / number /
 * missing counts and never throws; tone is `ok` at zero, `warn` otherwise.
 *
 * @param {Record<string, unknown> | null | undefined} validation
 * @returns {{ count: number, tone: "ok" | "warn", label: string }}
 */
export function summarizeBoqUnmatched(validation) {
  const raw =
    validation && typeof validation === "object" ? validation.boqUnmatchedRowCount : undefined;
  let count = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(count) || count < 0) count = 0;
  return {
    count,
    tone: count > 0 ? "warn" : "ok",
    label: count > 0 ? `${count} BOQ unmatched` : "BOQ all matched",
  };
}

/**
 * Highlight BOQ `<tr>`s by `boq_line_id` in a single pass — clears any prior
 * `.row-pick-match` first, so an empty list resets the table — and scrolls the
 * first match into view.
 *
 * @param {HTMLTableElement | null} tableEl
 * @param {string[]} lineIds
 * @returns {string[]} the line ids that actually matched a row
 */
export function highlightBoqRowsByLineIds(tableEl, lineIds) {
  if (!tableEl) return [];
  const headers = Array.from(tableEl.querySelectorAll("thead th")).map((th) =>
    th.textContent.trim().toLowerCase(),
  );
  const idx = headers.indexOf("boq_line_id");
  if (idx < 0) return [];
  const tbody = tableEl.querySelector("tbody");
  if (!tbody) return [];
  const wanted = new Set((lineIds || []).map((s) => String(s || "").trim()).filter(Boolean));
  const matched = [];
  let firstMatch = null;
  for (const tr of tbody.rows) {
    tr.classList.remove("row-pick-match");
    const val = String(tr.cells[idx]?.textContent || "").trim();
    if (val && wanted.has(val)) {
      tr.classList.add("row-pick-match");
      matched.push(val);
      if (!firstMatch) firstMatch = tr;
    }
  }
  scrollIntoViewRespectingMotion(firstMatch, { block: "nearest" });
  return matched;
}

/**
 * Pick → BOQ reverse-link in one call: resolve the BOQ line(s) a picked IFC
 * GlobalId backs (via the scope matrix) and highlight them on the BOQ table.
 * Raw `boq_lines.csv` rarely carries `ifc_global_id`, so this is the only way
 * to reverse-link a 3D pick to the commercial line.
 *
 * @param {HTMLTableElement | null} tableEl
 * @param {string} globalId
 * @param {Array<Record<string, string>>} scopeRows
 * @returns {string[]} the BOQ line ids that highlighted
 */
export function highlightBoqRowsForPickedIfc(tableEl, globalId, scopeRows) {
  const lineIds = resolveBoqLineIdsForIfc(globalId, buildIfcBoqReverseLookup(scopeRows));
  return highlightBoqRowsByLineIds(tableEl, lineIds);
}

/**
 * Build the Run Governance "BOQ unmatched" pill element from a manifest
 * validation block. Pure DOM factory (works in the browser + jsdom); the
 * caller appends it wherever the governance affordance lives.
 *
 * @param {Record<string, unknown> | null | undefined} validation
 * @returns {HTMLSpanElement}
 */
export function makeBoqUnmatchedPill(validation) {
  const summary = summarizeBoqUnmatched(validation);
  const pill = document.createElement("span");
  pill.id = "scope_boq_unmatched_pill";
  pill.className = "scope-unmatched-mark";
  pill.dataset.tone = summary.tone;
  pill.dataset.count = String(summary.count);
  pill.textContent = summary.label;
  pill.title =
    "BOQ lines that did not pin to a high-confidence IFC entity (publish manifest validation). " +
    "Open boq_unmatched_rows.csv for detail.";
  return pill;
}

/**
 * Wire one-time click-to-highlight on a BOQ table. Safe to call before
 * scope rows are loaded; the closure reads `getScopeRows()` on every
 * click so newly-arriving scope data joins automatically.
 *
 * @param {object} opts
 * @param {HTMLTableElement | null} opts.tableEl    The BOQ `<table>`.
 * @param {() => Array<Record<string, string>>} opts.getScopeRows
 *        Returns the latest scope matrix rows. Called once per click.
 * @param {(globalId: string) => boolean} opts.highlightFn
 *        Returns true when the highlight succeeded (entity exists).
 * @param {(message: string) => void} [opts.onPick]
 *        Optional callback for the "picked" status line.
 * @returns {() => void} disposer; removes the listener.
 */
export function wireBoqRowHighlightViaScope({
  tableEl,
  getScopeRows,
  highlightFn,
  onPick,
}) {
  if (!tableEl || typeof getScopeRows !== "function" || typeof highlightFn !== "function") {
    return () => {};
  }
  const wireKey = "luxonBoqHighlightWired";
  if (tableEl.dataset[wireKey]) return () => {};
  tableEl.dataset[wireKey] = "1";

  const onClick = (ev) => {
    const tr = ev.target.closest("tbody tr");
    if (!tr || !tableEl.contains(tr)) return;
    const headers = Array.from(tableEl.querySelectorAll("thead th")).map((th) =>
      th.textContent.trim().toLowerCase(),
    );
    const boqIdx = headers.indexOf("boq_line_id");
    const gidIdx = headers.indexOf("ifc_global_id");
    const boqLineId = boqIdx >= 0 ? (tr.cells[boqIdx]?.textContent || "").trim() : "";
    const directGid = gidIdx >= 0 ? (tr.cells[gidIdx]?.textContent || "").trim() : "";
    const lookup = buildBoqIfcLookup(getScopeRows());
    const gid = resolveIfcGlobalIdForBoq(boqLineId, lookup, directGid);
    if (!gid) {
      if (typeof onPick === "function") {
        onPick(
          `BOQ ${boqLineId || "row"} has no linked IFC GlobalId on this bid. ` +
            `Highlight the entity in the 3D scene to discover it.`,
        );
      }
      return;
    }
    if (highlightFn(gid)) {
      if (typeof onPick === "function") onPick(gid);
    }
  };

  tableEl.addEventListener("click", onClick);
  return () => {
    tableEl.removeEventListener("click", onClick);
    delete tableEl.dataset[wireKey];
  };
}
