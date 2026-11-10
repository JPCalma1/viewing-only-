import { tr } from "./i18n.js";
import { markRowRead } from "./row_grammar.js";
import { methodologySurfaceLine } from "./methodology_surface_line.js";

/**
 * Filled RCD¹ table — field UAT D3 leftover that honesty copy never closed.
 *
 * Operators still saw a blank form because the panel painted **counts**
 * (Clearance: 8) and typed ingest / RCD² inputs. This paints the extracted
 * parameter / value / unit / source rows so the table is data, not a form.
 * Never invents a row. Never auto-approves. Never auto-authors RCD² C/W/F.
 */

export const RCD_DRAFT_TABLE_CAPTION =
  "RCD¹ table from Process (machine draft — nothing here is approved; you approve on Bid Review)";

/**
 * What each row is, said in words — never a percent (field 2026-09-07: a
 * keyword hit with no number was read as an approved parameter).
 */
export const RCD_READ_MEASURED = "measured";
export const RCD_READ_KEYWORD = "keyword hit — no value; verify or drop";

/** Literals the FIL audit scans — keep in lockstep with the table paint. */
export const RCD_DRAFT_TABLE_I18N = Object.freeze([
  tr("RCD¹ table from Process (machine draft — nothing here is approved; you approve on Bid Review)"),
  tr("Group"),
  tr("Parameter"),
  tr("Value"),
  tr("Unit"),
  tr("Source"),
  tr("Read"),
  tr("measured"),
  tr("keyword hit — no value; verify or drop"),
  tr("Where it was read:"),
]);

/**
 * The read label for one row. A value = measured (whatever engine found it);
 * no value = a keyword hit that still needs a human — said, not hidden.
 * @param {{ value?: string }} row
 */
export function rcdReadLabel(row) {
  return String(row?.value || "").trim() ? RCD_READ_MEASURED : RCD_READ_KEYWORD;
}

/**
 * Normalize Process / package rows into the table shape.
 * @param {unknown} rows
 * @returns {{rcd_group: string, parameter: string, value: string, unit: string, statement: string, source_ref: string}[]}
 */
export function normalizeRcdDraftRows(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const rcd_group = String(raw.rcd_group || raw.group || "").trim();
    const parameter = String(raw.parameter || raw.id || raw.name || "").trim();
    if (!parameter) continue;
    const rel = String(raw.rel_path || raw.relPath || "").trim().replace(/\\/g, "/");
    const file = rel.split("/").filter(Boolean).pop() || "";
    const sniffed = String(raw.source_ref || raw.source || "").trim();
    const kept = {
      rcd_group,
      parameter,
      value: String(raw.value || raw.kind || "").trim(),
      unit: String(raw.unit || "").trim(),
      statement: String(raw.statement || "").trim(),
      source_ref: file || sniffed,
      confidence: String(raw.confidence || "").trim(),
    };
    for (const key of Object.keys(raw)) {
      if (key.startsWith("methodology_")) kept[key] = String(raw[key] ?? "").trim();
    }
    out.push(kept);
    if (out.length >= 200) break;
  }
  return out;
}

function _textCell(el, tag, text) {
  return el(tag, { text: text || "—" });
}

function _row(el, tag, cells) {
  const trEl = el(tag);
  for (const cell of cells) trEl.appendChild(cell);
  return trEl;
}

/**
 * Paint extracted RCD¹ rows as a filled table. Idempotent per host.
 * @param {HTMLElement} host
 * @param {object} opts
 * @param {(tag: string, opts?: object) => HTMLElement} opts.el
 * @param {(s: string) => string} [opts.tr]
 * @param {unknown} opts.rows
 * @returns {HTMLElement|null}
 */
export function appendRcdDraftTable(host, opts = {}) {
  if (!host || typeof opts.el !== "function") return null;
  const rows = normalizeRcdDraftRows(opts.rows);
  if (!rows.length) return null;
  const existing = host.querySelector("[data-rcd-draft-table]");
  if (existing) existing.remove();
  const t = typeof opts.tr === "function" ? opts.tr : (s) => s;
  const el = opts.el;
  const wrap = el("div", { cls: "rcd-draft-table-wrap" });
  wrap.dataset.rcdDraftTable = "1";
  wrap.appendChild(
    el("p", {
      cls: "rcd-section-title",
      text: t(RCD_DRAFT_TABLE_CAPTION),
    }),
  );
  const table = el("table", { cls: "rcd-draft-table versions-table" });
  const thead = el("thead");
  thead.appendChild(
    _row(el, "tr", [
      _textCell(el, "th", t("Group")),
      _textCell(el, "th", t("Parameter")),
      _textCell(el, "th", t("Value")),
      _textCell(el, "th", t("Unit")),
      _textCell(el, "th", t("Source")),
      _textCell(el, "th", t("Read")),
    ]),
  );
  table.appendChild(thead);
  const tbody = el("tbody");
  for (const row of rows) {
    // Field 2026-09-07: the sentence a keyword was found in is NOT the value.
    // Value shows the measured number or "—"; the sentence rides underneath
    // as "where it was read", visibly a snippet.
    const valueCell = _textCell(el, "td", row.value || "—");
    valueCell.dataset.rcdValue = row.value ? "measured" : "none";
    if (row.statement && row.statement !== row.value) {
      const snippet = el("div", { cls: "rcd-draft-snippet" });
      snippet.dataset.rcdSnippet = "1";
      snippet.style.cssText =
        "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted, #8a93a3);margin-top:2px;max-width:34ch;" +
        "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
      snippet.title = row.statement;
      snippet.textContent = `${t("Where it was read:")} ${row.statement}`;
      valueCell.appendChild(snippet);
    }
    const readCell = _textCell(el, "td", t(rcdReadLabel(row)));
    readCell.dataset.rcdRead = row.value ? "measured" : "keyword";
    if (!row.value) readCell.style.color = "#ffb3b3";
    const trEl = _row(el, "tr", [
      _textCell(el, "td", row.rcd_group || "—"),
      _textCell(el, "td", row.parameter),
      valueCell,
      _textCell(el, "td", row.unit || "—"),
      _textCell(el, "td", row.source_ref || "—"),
      readCell,
    ]);
    trEl.dataset.rcdRead = row.value ? "measured" : "keyword";
    // Row grammar (A4): measured or keyword, every Process row is a machine row until Approve.
    markRowRead(trEl, "machine");
    const method = methodologySurfaceLine(row, { activePrefix: opts.prefix });
    if (method) {
      const note = el("div", { cls: "rcd-draft-snippet" });
      note.dataset.methodologyLine = "1";
      note.textContent = method;
      const cell = trEl.lastChild;
      if (cell) cell.appendChild(note);
    }
    tbody.appendChild(trEl);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  host.appendChild(wrap);
  return wrap;
}

export default { normalizeRcdDraftRows, appendRcdDraftTable, rcdReadLabel, RCD_DRAFT_TABLE_CAPTION };
