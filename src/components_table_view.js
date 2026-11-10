/**
 * STEP library table + maturity funnel — extracted from components_panel
 * for file-budget (panel stays the mount/orchestration surface).
 */

import { tr } from "./i18n.js";
import { showInScene } from "./scene/show_in_scene.js";
import { pathwayButton } from "./pathway_button.js";
import { AGILE_REMINT_STALE_COMPONENTS_TITLE } from "./agile_remint_face.js";
import {
  modalityColorForRow,
  MODALITY_COLORS,
  MODALITY_LEGEND,
} from "./step_modality_color.js";

const STAGE_ORDER = [
  "boq-only",
  "quantified",
  "costed",
  "coordinated",
  "fabrication-ready",
];

// User-friendly labels for each stage. Keep these short -- they appear
// as table cell badges and as pill counts above the table.
const STAGE_LABELS = {
  "boq-only": "BOQ only",
  "quantified": "Quantified",
  "costed": "Costed",
  "coordinated": "Coordinated",
  "fabrication-ready": "Fab-ready",
  "unknown": "Unknown",
};

const STAGE_HINTS = {
  "boq-only":
    "BOQ row exists but no drawing is linked yet. Estimator needs to point at a current plan or spec.",
  "quantified":
    "Quantity + a current controlling drawing. Ready to price.",
  "costed":
    "Quantified + we found a historical rate from past projects. Suggested rate is visible in the Data cost table.",
  "coordinated":
    "Quantified + matched to an IFC element in a 3D scene. Click the row to highlight in the model.",
  "fabrication-ready":
    "Drawing, model, and STEP file are linked. File availability only — not verified, not authorized, not fabricated, not as-built.",
  "unknown":
    "No BOQ identity — should not normally appear. Open the source CSV to check.",
};

// Columns we render in the table, in display order. The full row is
// still in memory so a future "expand row" feature can show every
// column without re-fetching.
const TABLE_COLUMNS = [
  { key: "maturity_stage", label: "Stage" },
  { key: "boq_line_id", label: "BOQ" },
  { key: "section_path", label: "Section" },
  { key: "description", label: "Description" },
  { key: "uom", label: "Unit" },
  { key: "total_qty", label: "Qty" },
  { key: "amount_php", label: "Amount (PHP)" },
  { key: "controlling_doc_id", label: "Drawing" },
  { key: "controlling_doc_status", label: "Drawing status" },
  { key: "ifc_global_id", label: "IFC GUID" },
  { key: "scene_id", label: "Scene" },
  { key: "step_artifact_status", label: "STEP" },
  { key: "historical_rate_median_php", label: "Hist rate" },
  { key: "historical_match_method", label: "Match" },
  { key: "__tray", label: "Tray" },
];

const UNREAD_COMPONENT = {
  identity_map_unread: "The component key is not on this bid yet. Request reprocess, then Open.",
  component_unresolved: "This row has no mark in the model, so no component key was assigned.",
  ambiguous_component: "More than one component matches this mark. Open the model and pick one.",
};
const UNREAD_COMPONENT_FALLBACK = "This row has no component key yet.";

function columnsFor(rows) {
  const hasKey = (rows || []).some((row) => String(row?.component_key || "").trim());
  if (!hasKey) return TABLE_COLUMNS;
  const cols = TABLE_COLUMNS.slice();
  const at = cols.findIndex((col) => col.key === "boq_line_id");
  cols.splice(at + 1, 0, { key: "component_key", label: tr("Component") });
  return cols;
}

function paintComponentKey(td, row) {
  const raw = String(row?.component_key || "").trim();
  if (!raw || raw.startsWith("unread:")) {
    const code = raw.startsWith("unread:") ? raw.slice("unread:".length) : "component_unresolved";
    td.textContent = tr(UNREAD_COMPONENT[code] || UNREAD_COMPONENT_FALLBACK);
    td.dataset.componentUnread = "1";
    return;
  }
  const link = el("button", {
    cls: "components-doc-link",
    text: raw,
    title: tr("Show this component in the model"),
  });
  link.type = "button";
  link.dataset.componentKey = raw;
  link.addEventListener("click", (ev) => {
    ev.stopPropagation();
    try {
      showInScene(window.__luxon_viewer__, [`component:${raw}`], { source: "user" });
    } catch {
      /* the scene door paints its own refusal */
    }
  });
  td.appendChild(link);
}

// CSV parsing now lives in the shared, quoted-field-aware `lib/csv.js`
// (`parseDelimited`) and the catalogue fetch in `workspace/catalogue_source.js`
// — the migration the old local parser's comment anticipated. The panel no
// longer mis-splits a description containing a comma, and the components.csv
// download is shared with the parts-bank reuse bridge instead of duplicated.

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  return node;
}

export function countByStage(rows) {
  const counts = Object.fromEntries(STAGE_ORDER.map((s) => [s, 0]));
  let stale = 0;
  for (const r of rows) {
    const stage = (r.maturity_stage || "").trim();
    if (stage in counts) counts[stage] += 1;
    if ((r.has_stale_drawing || "").trim().toLowerCase() === "true") stale += 1;
  }
  return { counts, stale, total: rows.length };
}

export function renderFunnelHeader(host, { counts, stale, total }, opts = {}) {
  host.innerHTML = "";
  const wrap = el("div", { cls: "components-funnel" });
  const total_pill = el("span", {
    cls: "luxon-pill components-funnel-total",
    text: `${total} component${total === 1 ? "" : "s"}`,
  });
  wrap.appendChild(total_pill);

  for (const stage of STAGE_ORDER) {
    const pill = el("button", {
      cls: `luxon-pill components-stage-${stage}`,
      title: STAGE_HINTS[stage],
      text: `${STAGE_LABELS[stage]}: ${counts[stage]}`,
    });
    pill.type = "button";
    pill.dataset.stage = stage;
    wrap.appendChild(pill);
  }
  if (stale > 0) {
    // Only render a clickable control when we can actually route to Docs;
    // otherwise show the same count as an inert indicator, never a dead button.
    const canOpen = typeof opts.onOpenDocs === "function";
    const pill = el(canOpen ? "button" : "span", {
      cls: "luxon-pill components-funnel-stale",
      text: `${stale} with stale drawing`,
      title: tr(AGILE_REMINT_STALE_COMPONENTS_TITLE),
    });
    if (canOpen) {
      pill.type = "button";
      pill.addEventListener("click", () => opts.onOpenDocs());
    }
    wrap.appendChild(pill);
  }
  host.appendChild(wrap);
}

// Make a doc-status cell ("replaced" / "needs review") a path to its
// controlling drawing in Document Control instead of an inert badge.
function _linkStatusToDoc(node, docId) {
  const id = String(docId || "").trim();
  if (!id) return;
  node.classList.add("components-doc-link");
  node.setAttribute("role", "button");
  node.setAttribute("tabindex", "0");
  const go = (ev) => {
    ev.stopPropagation();
    try {
      window.eventBus?.publish?.("request:open_panel", { id: "docs", docId: id });
    } catch {
      /* deep-link is best-effort */
    }
  };
  node.addEventListener("click", go);
  node.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      go(ev);
    }
  });
}

export function renderTable(
  host,
  rows,
  {
    stageFilter,
    onRowClick,
    onAddToTray,
    imagesForDoc,
    onOpenImages,
    emptyLeedFilter,
    patternGreen = false,
  },
) {
  host.innerHTML = "";
  const filtered = stageFilter
    ? rows.filter((r) => (r.maturity_stage || "").trim() === stageFilter)
    : rows;

  if (patternGreen) {
    const legend = el("div", {
      cls: "components-modality-legend",
      text: tr(MODALITY_LEGEND),
    });
    legend.style.cssText =
      "font-size:var(--lux-fs-xs, 0.8rem);color:#9aa0a6;margin:0 0 8px;line-height:1.4;display:flex;flex-wrap:wrap;gap:8px;align-items:center";
    for (const [key, color] of Object.entries(MODALITY_COLORS)) {
      const chip = el("span", {
        text: key === "form" ? "Form" : key === "formless" ? "Formless" : "Fix",
      });
      chip.style.cssText = `border-left:3px solid ${color};padding:1px 6px;background:#1b1e25;border-radius:4px;color:#e8eaed;font-weight:600`;
      legend.appendChild(chip);
    }
    host.appendChild(legend);
  }

  if (filtered.length === 0) {
    const empty = el("div", { cls: "components-empty" });
    if (emptyLeedFilter === "met") {
      empty.textContent = tr(
        "No parts with full LEED evidence met. Clear the LEED filter or attach evidence, then refresh.",
      );
      empty.appendChild(
        pathwayButton(tr("Open LEED tab →"), { id: "components", view: "leed" }),
      );
    } else if (emptyLeedFilter === "gaps") {
      empty.textContent = tr(
        "No parts with LEED gaps on this bid. Clear the filter or open the LEED tab for coverage.",
      );
      empty.appendChild(
        pathwayButton(tr("Open LEED tab →"), { id: "components", view: "leed" }),
      );
    } else {
      empty.textContent = stageFilter
        ? `No components at stage "${STAGE_LABELS[stageFilter] || stageFilter}". Tap a different pill above to widen the view.`
        : tr(
            "No BOQ component rows yet. Add the BOQ workbook to the bid, Request reprocess, Approve, then Open.",
          );
      if (!stageFilter) {
        empty.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      }
    }
    host.appendChild(empty);
    return;
  }

  const table = el("table", { cls: "components-table" });
  const thead = el("thead");
  const trh = el("tr");
  const columns = columnsFor(rows);
  for (const col of columns) {
    trh.appendChild(el("th", { text: col.label }));
  }
  thead.appendChild(trh);
  table.appendChild(thead);

  const tbody = el("tbody");
  for (const r of filtered) {
    const tr = el("tr");
    if ((r.has_stale_drawing || "").trim().toLowerCase() === "true") {
      tr.classList.add("components-row-stale");
    }
    tr.dataset.boqLineId = r.boq_line_id || "";
    tr.dataset.ifcGlobalId = r.ifc_global_id || "";
    const tint = modalityColorForRow(r, { patternGreen });
    if (tint) {
      tr.style.boxShadow = `inset 3px 0 0 ${tint.color}`;
      tr.title = `${tr("Modality")}: ${tint.label}`;
    }

    for (const col of columns) {
      const raw = (r[col.key] ?? "").toString();
      const td = el("td");
      if (col.key === "component_key") {
        paintComponentKey(td, r);
        tr.appendChild(td);
        continue;
      }
      if (col.key === "__tray") {
        if (typeof onAddToTray === "function") {
          const trayBtn = el("button", {
            cls: "panel-quick-btn",
            text: "Add",
            title: "Add to deliverables",
          });
          trayBtn.type = "button";
          trayBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            try {
              onAddToTray({
                type: "fabrication_package",
                filters: { ifc_global_id: String(r.ifc_global_id || "") },
              });
            } catch {
              /* ignore */
            }
          });
          td.appendChild(trayBtn);
        }
        // Parts → procurement seam: draft an RFQ for this part. Prefer a
        // part_type ref, else the BOQ line, else a freetext line from the
        // description. Opens Purchase Orders with the line staged for review.
        const rfqBtn = el("button", {
          cls: "panel-quick-btn",
          text: "RFQ",
          title: "Draft a purchase order for this part",
        });
        rfqBtn.type = "button";
        rfqBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const refKind = r.part_type_id ? "part_type" : r.boq_line_id ? "boq_line" : "freetext";
          const refId = r.part_type_id || r.boq_line_id || "";
          try {
            window.eventBus?.publish?.("request:open_panel", {
              id: "procurement",
              draftLine: {
                ref_kind: refKind,
                ref_id: String(refId),
                description: String(r.description || ""),
                uom: String(r.uom || ""),
                qty: r.total_qty == null ? "" : r.total_qty,
              },
            });
          } catch {
            /* deep-link is best-effort */
          }
        });
        td.appendChild(rfqBtn);
        tr.appendChild(td);
        continue;
      }
      if (col.key === "maturity_stage" && raw) {
        const badge = el("span", {
          cls: `luxon-pill components-stage-${raw}`,
          text: STAGE_LABELS[raw] || raw,
          title: STAGE_HINTS[raw] || "",
        });
        if (tint) {
          badge.style.borderLeft = `3px solid ${tint.color}`;
          badge.title = `${STAGE_HINTS[raw] || ""} · ${tr("Modality")}: ${tint.label}`.trim();
        }
        td.appendChild(badge);
      } else if (col.key === "controlling_doc_status" && raw === "superseded") {
        const span = el("span", {
          cls: "components-doc-status components-doc-status-superseded",
          text: "replaced",
          title:
            "This drawing has been replaced by a newer revision. The component should re-link to the current drawing before pricing.",
        });
        _linkStatusToDoc(span, r.controlling_doc_id);
        td.appendChild(span);
      } else if (col.key === "controlling_doc_status" && raw === "needs_review") {
        const span = el("span", {
          cls: "components-doc-status components-doc-status-needs-review",
          text: "needs review",
          title:
            "The supersede rule could not decide which revision is current. A human should confirm.",
        });
        _linkStatusToDoc(span, r.controlling_doc_id);
        td.appendChild(span);
      } else if (col.key === "controlling_doc_id" && raw) {
        // The drawing id is a path to its controlling document (was inert
        // text): click → Document Control focused on this drawing. Plus the
        // parts-bank → Images bridge: when the Image Bank holds reference
        // imagery for this drawing, show a count badge that jumps to the
        // Images tab filtered to it.
        const docLink = el("span", {
          cls: "components-doc-link",
          text: raw,
          title: `Open ${raw} in Document Control`,
        });
        docLink.setAttribute("role", "button");
        docLink.setAttribute("tabindex", "0");
        const goDoc = (ev) => {
          ev.stopPropagation();
          try {
            window.eventBus?.publish?.("request:open_panel", { id: "docs", docId: raw });
          } catch {
            /* deep-link is best-effort */
          }
        };
        docLink.addEventListener("click", goDoc);
        docLink.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            goDoc(ev);
          }
        });
        td.appendChild(docLink);
        const imgs = typeof imagesForDoc === "function" ? imagesForDoc(raw) : [];
        if (imgs && imgs.length) {
          const badge = el("button", {
            cls: "luxon-pill",
            text: `🖼 ${imgs.length}`,
            title: `${imgs.length} reference image${imgs.length === 1 ? "" : "s"} for ${raw} — open the Images bank`,
          });
          badge.type = "button";
          badge.addEventListener("click", (ev) => {
            ev.stopPropagation();
            try {
              onOpenImages?.(raw);
            } catch {
              /* best-effort */
            }
          });
          td.appendChild(badge);
        }
      } else if (col.key === "historical_rate_median_php" && raw) {
        td.textContent = `₱${raw}`;
      } else {
        td.textContent = raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
        if (raw.length > 80) td.title = raw;
      }
      tr.appendChild(td);
    }
    if (onRowClick) {
      tr.addEventListener("click", () => onRowClick(r));
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  host.appendChild(table);
}

