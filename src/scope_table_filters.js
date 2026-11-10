/**
 * Scope coverage table filters — including OSM / CSM / by_others sourcing.
 * Kept out of main.js (god-file) so chips can grow without budget growth.
 */

import { diagnoseBoqLines, paintBoqJoinDiagnostics, resolveLiveBoqJoinInputs } from "./boq_join_diagnostics.js";
import { tr } from "./i18n.js";
import { makeBoqUnmatchedPill } from "./boq_highlight.js";
import { dfmaState } from "./state/stores.js";
import { S } from "./viewer_main_state.js";

/** @typedef {"all"|"unmatched"|"low_confidence"|"osm"|"csm"|"by_others"} ScopeTableFilter */

/** @type {ReadonlyArray<[ScopeTableFilter, string]>} */
export const SCOPE_FILTER_OPTIONS = Object.freeze([
  ["all", "All"],
  ["unmatched", "Unmatched"],
  ["low_confidence", "Low confidence"],
  ["osm", "OSM"],
  ["csm", "CSM"],
  ["by_others", "By others"],
]);

/**
 * Normalize a scope_matrix sourcing cell (mirrors production_command backend).
 * @param {string} value
 * @returns {"osm"|"csm"|"by_others"|""}
 */
export function normalizeSourcingClass(value) {
  const v = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[-_]/g, " ");
  if (!v) return "";
  if (
    ["osm", "owner", "client", "owner supplied", "client supplied", "by owner", "by client", "ofci", "of"].includes(
      v,
    ) ||
    v.includes("owner") ||
    v.includes("client")
  ) {
    return "osm";
  }
  if (
    ["by others", "others", "nic", "not in contract", "excluded", "by other", "other contractor"].includes(v) ||
    v.includes("other") ||
    v.startsWith("nic")
  ) {
    return "by_others";
  }
  if (
    ["csm", "contractor", "contractor supplied", "us", "mdcc", "by contractor", "cfci"].includes(v) ||
    v.includes("contractor")
  ) {
    return "csm";
  }
  return "";
}

/**
 * @param {Record<string, string>} row
 * @param {ScopeTableFilter} filter
 */
export function scopeRowMatchesFilter(row, filter) {
  const flags = String(row?.review_flags || "");
  if (filter === "unmatched") {
    return flags.includes("unmatched") || flags.includes("missing_ifc_element");
  }
  if (filter === "low_confidence") {
    return flags.includes("low_confidence") || String(row?.review_status || "") === "needs_review";
  }
  if (filter === "osm" || filter === "csm" || filter === "by_others") {
    const raw =
      row?.sourcing_class || row?.supply_by || row?.supplied_by || row?.supply_responsibility || "";
    const cls = normalizeSourcingClass(raw);
    // Unstated supply defaults to CSM (commercial spec).
    if (filter === "csm") return cls === "csm" || cls === "";
    return cls === filter;
  }
  return true;
}

/**
 * @param {HTMLElement|null} scopeHint
 * @param {() => void} onChange
 * @param {{ filterRef: { current: ScopeTableFilter }, manifestValidation?: object|null, document?: Document }} opts
 */
export function mountScopeTableFilters(scopeHint, onChange, opts) {
  const doc = opts?.document || (typeof document !== "undefined" ? document : null);
  if (!scopeHint || !doc || doc.getElementById("scope_filter_bar")) return;
  const filterRef = opts.filterRef;
  const bar = doc.createElement("div");
  bar.id = "scope_filter_bar";
  bar.className = "scope-filter-bar";
  bar.dataset.scopeSourcingFilters = "1";
  for (const [val, label] of SCOPE_FILTER_OPTIONS) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "scope-filter-btn";
    btn.dataset.filter = val;
    btn.textContent = tr(label);
    btn.title =
      val === "osm"
        ? tr("Owner Supplied Material — customer buys; interface into Form · Formless · Fix")
        : val === "csm"
          ? tr("Contractor Supplied Material")
          : val === "by_others"
            ? tr("Supplied / installed by others")
            : "";
    btn.setAttribute("aria-pressed", filterRef.current === val ? "true" : "false");
    btn.addEventListener("click", () => {
      filterRef.current = val;
      for (const b of bar.querySelectorAll(".scope-filter-btn")) {
        b.setAttribute("aria-pressed", b.dataset.filter === val ? "true" : "false");
      }
      onChange();
    });
    bar.appendChild(btn);
  }
  bar.appendChild(makeBoqUnmatchedPill(opts.manifestValidation));
  const manifest = opts.manifest ?? (typeof opts.getManifest === "function" ? opts.getManifest() : S.manifestData);
  const dfma = opts.dfma ?? (typeof opts.getDfma === "function" ? opts.getDfma() : dfmaState.get());
  const liveJoin = resolveLiveBoqJoinInputs({
    manifest,
    dfma,
    boqLines: opts.boqLines,
    rooms: opts.rooms,
    formMarks: opts.formMarks,
  });
  const boqJoin = diagnoseBoqLines(liveJoin.boqLines, { rooms: liveJoin.rooms, marks: liveJoin.formMarks });
  if (boqJoin.length) {
    const joinHost = doc.createElement("div");
    joinHost.dataset.boqJoinHost = "scope";
    paintBoqJoinDiagnostics(joinHost, boqJoin, { document: doc });
    bar.appendChild(joinHost);
  }
  scopeHint.insertAdjacentElement("afterend", bar);
}
