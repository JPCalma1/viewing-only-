/**
 * Bid Review vacuum yield — PDFs were read; unread categories must be said.
 *
 * Production 2026-09-08 bid luxos:
 * - `pages_scanned=2765`, `rcd_baseline_proposals=176` (status pass), no
 *   `rcd_interiors_rows` (FW-16).
 * - `plan_index` 240 jpg/png, `pdf_page_index` 0 image rows, no `ocr_pages`
 *   (FW-17). Treating PDF text as the whole vacuum is SILENT.
 * - 7 `typical_layouts` cue rows, all `typical_unit`, 0 `layout_name` (FW-19).
 *   Bid Review listed them as RCD baseline candidates — SILENT on ONM keys.
 * - Human Apply still posted those dumps as `layout_key=typical-unit` (FW-20).
 * State wins when `state.read` is present (ONE_EXPERIENCE G2). CSV fills
 * interiors / OCR only when the as-of read does not already say those
 * metrics. typical_layouts ONM dumps stay CSV-only. Never invent rows,
 * scores, or percentages. CAD-only (no pages) stays FW-13.
 */

import {
  stateReadMetricNumber,
  stateReadMetricSaid,
  stateReadPresent,
} from "./state_read_face.js";

export const RCD_VACUUM_YIELD_INTERIORS_ABSENT_LINE =
  "PDFs were read but this Process never wrote rcd_interiors_rows — the interiors dialect did not run. Cue rows are keyword hits, not a filled RCD¹. Request reprocess so interiors reads keynotes, finish legends and schedules. Founder: put OPENCLAW_LLM_API_KEY on the droplet so GLM/vision can run.";

export const RCD_VACUUM_YIELD_INTERIORS_ZERO_LINE =
  "PDFs were read and the interiors dialect wrote 0 rows. Cue keyword hits stay on Bid Review — they are not RCD¹. Request reprocess if the droplet is newer; Founder: put OPENCLAW_LLM_API_KEY on the droplet so GLM/vision can run.";

export const RCD_VACUUM_YIELD_EMPTY_COUNT =
  "{empty} of {total} cue row(s) have no value.";

export const RCD_VACUUM_YIELD_IMAGES_UNREAD_LINE =
  "{n} image file(s) in the kit (jpg/png) were not read as pages — this Process never wrote ocr_pages. Request reprocess so image files become page rows. Founder: droplet LLM key for vision OCR.";

export const RCD_VACUUM_YIELD_ONM_NO_KEYS_LINE =
  "{n} typical_layouts cue row(s) have no layout_name — they are title-block dumps, not ONM keys. Request reprocess so interiors writes drawing titles as typical_layouts.layout_name (the room type ONM seeds from).";

export const RCD_APPLY_ONM_HELD_LINE =
  "{n} typical_layouts cue row(s) stay on Bid Review — they have no named layout (no layout_name / typical phrase). Apply does not write them as RCD¹ / ONM keys. Request reprocess so interiors writes drawing titles as typical_layouts.layout_name.";

export const RCD_VACUUM_YIELD_NEXT_LABEL = "Review / Approve on Platform Command →";
export const RCD_VACUUM_YIELD_NEXT_PANEL = "manufacturing";

const _KIT_IMAGE_EXT = /\.(jpe?g|png|tif|tiff|webp)$/i;

/**
 * Count jpg/png/tif/webp in plan_index — never invents a count without rows.
 * @param {Array<{file_name?: string, rel_path?: string}>|null|undefined} planRows
 */
export function countKitImageFiles(planRows) {
  const list = Array.isArray(planRows) ? planRows : [];
  return list.filter((r) =>
    _KIT_IMAGE_EXT.test(String(r.file_name || r.rel_path || "")),
  ).length;
}

/**
 * Count typical_layouts vs valued layout_name — ONM seeds from layout_name.
 * Never invents a count without rows on the CSV.
 * @param {Array<{rcd_group?: string, parameter?: string, value?: string}>|null|undefined} rcdRows
 */
export function typicalLayoutOnmFrom(rcdRows) {
  const list = Array.isArray(rcdRows) ? rcdRows : [];
  const typical = list.filter((r) => String(r.rcd_group || "") === "typical_layouts");
  const layoutNameCount = typical.filter(
    (r) =>
      String(r.parameter || "") === "layout_name" && String(r.value || "").trim(),
  ).length;
  return {
    typicalCount: typical.length,
    layoutNameCount,
    onmKeysAbsent: typical.length > 0 && layoutNameCount === 0,
  };
}

const _LAYOUT_PHRASE =
  /\btypical\s+(guest\s*rooms?|units?|bath(?:rooms?)?|toilets?|floors?|layouts?|rooms?|kitchens?|corridors?|suites?|wards?|classrooms?|offices?|apartments?|flats?|bays?|modules?)\b/i;
const _NAMED_LAYOUT =
  /\b(?:type|unit\s+type|room\s+type|layout)\s+([A-Z]{1,2}\d?|\d{1,2}[A-Z]?)\b/i;

/**
 * Same rule as cad_pipeline.transform.rcd_layout_keys.typical_layout_apply_worthy.
 * Server remains the authority; the UI uses this only to count Apply and paint.
 * @param {{rcd_group?: string, parameter?: string, value?: string, statement?: string}|null|undefined} row
 */
export function typicalLayoutApplyWorthy(row) {
  const param = String(row?.parameter || "").trim().toLowerCase();
  const statement = String(row?.statement || "").trim();
  const value = String(row?.value || "").trim();
  if (param === "layout_name") return Boolean((statement || value).trim());
  if (param === "typical_unit") return _LAYOUT_PHRASE.test(statement) || _NAMED_LAYOUT.test(statement);
  return true;
}

/**
 * Split Process proposal rows into Apply payload vs typical_layouts held on Bid Review.
 * @param {Array<object>|null|undefined} rows
 */
export function splitRcdApplyRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const apply = [];
  const heldTypical = [];
  for (const r of list) {
    if (String(r?.rcd_group || "") === "typical_layouts" && !typicalLayoutApplyWorthy(r)) {
      heldTypical.push(r);
    } else {
      apply.push(r);
    }
  }
  return { apply, heldTypical };
}

/**
 * Paint Apply-held typical_layouts (FW-20). Counts from the CSV on screen.
 * @param {HTMLElement|null|undefined} host
 * @param {number} heldCount
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function }} [opts]
 */
export function paintRcdApplyOnmHeldLine(host, heldCount, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const n = Number(heldCount) || 0;
  const prev = host.querySelector?.("[data-rcd-apply-onm]");
  if (!(n > 0)) {
    if (prev) prev.remove();
    return null;
  }
  const wrap = prev || doc.createElement("div");
  wrap.dataset.rcdApplyOnm = "held";
  wrap.className = "vcat-hint";
  wrap.style.cssText =
    "margin:6px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;font-weight:600;line-height:1.35";
  wrap.replaceChildren();
  wrap.appendChild(
    doc.createTextNode(t(RCD_APPLY_ONM_HELD_LINE).replace("{n}", String(n))),
  );
  if (typeof opts.pathwayButton === "function") {
    wrap.appendChild(doc.createTextNode(" "));
    wrap.appendChild(
      opts.pathwayButton(
        t(RCD_VACUUM_YIELD_NEXT_LABEL),
        { id: RCD_VACUUM_YIELD_NEXT_PANEL },
        { document: doc },
      ),
    );
  }
  if (!prev) host.appendChild(wrap);
  return wrap;
}

/**
 * @param {{ pagesScanned?: number, interiorsMetricPresent?: boolean, interiorsRows?: number }} facts
 * @returns {"none"|"interiors_absent"|"interiors_zero"|"ok"}
 */
export function vacuumYieldKind(facts = {}) {
  if (!(Number(facts.pagesScanned) > 0)) return "none";
  if (!facts.interiorsMetricPresent) return "interiors_absent";
  if (Number(facts.interiorsRows) === 0) return "interiors_zero";
  return "ok";
}

/**
 * @param {Array<{metric?: string, value?: string}>|null|undefined} readinessRows
 * @param {Array<{value?: string}>|null|undefined} rcdRows
 * @param {Array<object>|null|undefined} [planRows]
 * @param {{ read?: { present?: boolean } }|null|undefined} [state]
 */
export function vacuumYieldFrom(readinessRows, rcdRows, planRows, state) {
  const list = Array.isArray(readinessRows) ? readinessRows : [];
  const find = (name) => list.find((r) => String(r.metric || "") === name);
  let pagesScanned = Number(find("pages_scanned")?.value) || 0;
  let interiorsMetricPresent = Boolean(find("rcd_interiors_rows"));
  let interiorsRows = interiorsMetricPresent ? Number(find("rcd_interiors_rows").value) || 0 : 0;
  const rows = Array.isArray(rcdRows) ? rcdRows : [];
  const rcdEmpty = rows.filter((r) => !String(r.value || "").trim()).length;
  const imageCount = countKitImageFiles(planRows);
  let imageUnread = pagesScanned > 0 && imageCount > 0 && !find("ocr_pages");
  if (stateReadPresent(state)) {
    const pages = stateReadMetricNumber(state, "pages_scanned");
    if (pages != null) pagesScanned = pages;
    if (stateReadMetricSaid(state, "rcd_interiors_rows")) {
      interiorsMetricPresent = true;
      const n = stateReadMetricNumber(state, "rcd_interiors_rows");
      interiorsRows = n != null ? n : 0;
    } else {
      interiorsMetricPresent = false;
      interiorsRows = 0;
    }
    if (stateReadMetricSaid(state, "ocr_pages")) imageUnread = false;
    else imageUnread = pagesScanned > 0 && imageCount > 0 && !find("ocr_pages");
  }
  const kind = vacuumYieldKind({ pagesScanned, interiorsMetricPresent, interiorsRows });
  const onm = typicalLayoutOnmFrom(rows);
  return {
    kind,
    pagesScanned,
    interiorsMetricPresent,
    interiorsRows,
    rcdTotal: rows.length,
    rcdEmpty,
    imageCount,
    imageUnread,
    typicalCount: onm.typicalCount,
    layoutNameCount: onm.layoutNameCount,
    onmKeysAbsent: onm.onmKeysAbsent,
  };
}

/**
 * @param {ReturnType<typeof vacuumYieldFrom>} view
 * @param {(s: string) => string} [tr]
 */
export function vacuumYieldText(view, tr) {
  const t = typeof tr === "function" ? tr : (s) => s;
  if (!view) return "";
  const parts = [];
  if (view.kind === "interiors_absent") parts.push(t(RCD_VACUUM_YIELD_INTERIORS_ABSENT_LINE));
  else if (view.kind === "interiors_zero") parts.push(t(RCD_VACUUM_YIELD_INTERIORS_ZERO_LINE));
  if ((view.kind === "interiors_absent" || view.kind === "interiors_zero") && view.rcdTotal > 0) {
    parts.push(
      t(RCD_VACUUM_YIELD_EMPTY_COUNT)
        .replace("{empty}", String(view.rcdEmpty))
        .replace("{total}", String(view.rcdTotal)),
    );
  }
  if (view.imageUnread) {
    parts.push(
      t(RCD_VACUUM_YIELD_IMAGES_UNREAD_LINE).replace("{n}", String(view.imageCount)),
    );
  }
  if (view.onmKeysAbsent) {
    parts.push(
      t(RCD_VACUUM_YIELD_ONM_NO_KEYS_LINE).replace("{n}", String(view.typicalCount)),
    );
  }
  return parts.join(" ");
}

/**
 * Paint or clear the yield line on Bid Review.
 * @param {HTMLElement|null|undefined} host
 * @param {Array<object>|null|undefined} readinessRows
 * @param {Array<object>|null|undefined} rcdRows
 * @param {{ document?: Document, tr?: (s: string) => string, pathwayButton?: Function, planRows?: Array<object>, state?: object }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintRcdVacuumYieldLine(host, readinessRows, rcdRows, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument;
  if (!doc?.createElement) return null;
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const view = vacuumYieldFrom(readinessRows, rcdRows, opts.planRows, opts.state);
  const showInteriors = view.kind === "interiors_absent" || view.kind === "interiors_zero";
  const show = showInteriors || view.imageUnread || view.onmKeysAbsent;
  const prev = host.querySelector?.("[data-rcd-vacuum-yield]");
  if (!show) {
    if (prev) prev.remove();
    return null;
  }
  const wrap = prev || doc.createElement("div");
  wrap.dataset.rcdVacuumYield = showInteriors ? view.kind : view.imageUnread ? "images" : "onm";
  if (view.imageUnread) wrap.dataset.rcdVacuumImages = "unread";
  else delete wrap.dataset.rcdVacuumImages;
  if (view.onmKeysAbsent) wrap.dataset.rcdVacuumOnm = "no_keys";
  else delete wrap.dataset.rcdVacuumOnm;
  wrap.className = "vcat-hint";
  wrap.style.cssText =
    "margin:6px 0 8px;font-size:var(--lux-fs-xs, 0.8rem);color:#f5c97c;font-weight:600;line-height:1.35";
  wrap.replaceChildren();
  wrap.appendChild(doc.createTextNode(vacuumYieldText(view, t)));
  if (typeof opts.pathwayButton === "function") {
    wrap.appendChild(doc.createTextNode(" "));
    wrap.appendChild(
      opts.pathwayButton(
        t(RCD_VACUUM_YIELD_NEXT_LABEL),
        { id: RCD_VACUUM_YIELD_NEXT_PANEL },
        { document: doc },
      ),
    );
  }
  if (!prev) host.appendChild(wrap);
  return wrap;
}

export default {
  RCD_VACUUM_YIELD_INTERIORS_ABSENT_LINE,
  RCD_VACUUM_YIELD_INTERIORS_ZERO_LINE,
  RCD_VACUUM_YIELD_EMPTY_COUNT,
  RCD_VACUUM_YIELD_IMAGES_UNREAD_LINE,
  RCD_VACUUM_YIELD_ONM_NO_KEYS_LINE,
  RCD_VACUUM_YIELD_NEXT_LABEL,
  RCD_VACUUM_YIELD_NEXT_PANEL,
  countKitImageFiles,
  typicalLayoutOnmFrom,
  typicalLayoutApplyWorthy,
  splitRcdApplyRows,
  paintRcdApplyOnmHeldLine,
  RCD_APPLY_ONM_HELD_LINE,
  vacuumYieldKind,
  vacuumYieldFrom,
  vacuumYieldText,
  paintRcdVacuumYieldLine,
};
