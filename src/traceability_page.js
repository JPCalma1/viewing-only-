/**
 * Paint the R4 traceability page from the gateway projection.
 * Copies fields onto the DOM — never recomputes yield or hashes.
 */

import { rowsWithValues } from "./dry_yield_face.js";
import { tr } from "./i18n.js";

export const TRACE_PAGE_ATTR = "data-trace-page";

function _int(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function _el(doc, tag, attrs, text) {
  const n = doc.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && v !== "") n.setAttribute(k, String(v));
    }
  }
  if (text != null) n.textContent = text;
  return n;
}

function _line(doc, attr, text) {
  const p = _el(doc, "p", { [attr]: "1" });
  p.style.cssText = "margin:0 0 4px;white-space:pre-wrap";
  p.textContent = text;
  return p;
}

export function yieldLine(page) {
  const yld = page?.yield && typeof page.yield === "object" ? page.yield : {};
  const bits = [];
  const rows = rowsWithValues(yld);
  if (rows != null) bits.push(`${rows} rows with values`);
  const interiors = _int(page?.rcd_interiors_rows ?? yld.rcd_interiors_rows);
  if (interiors != null) bits.push(`${interiors} interiors rows`);
  const images = _int(yld.ocr_pages_read ?? yld.images_read);
  if (images != null) bits.push(`${images} images read`);
  const gate = page?.feed_gate && typeof page.feed_gate === "object" ? page.feed_gate : {};
  const quarantined = _int(gate.quarantined);
  bits.push(`${quarantined == null ? 0 : quarantined} quarantined`);
  return bits.join(" · ");
}

export function diffLine(page) {
  const byCsv = page?.diff_vs_live?.by_csv && typeof page.diff_vs_live.by_csv === "object"
    ? page.diff_vs_live.by_csv
    : {};
  const parts = Object.entries(byCsv).map(([name, block]) => {
    const b = block && typeof block === "object" ? block : {};
    return `${name} +${_int(b.added) ?? 0} new · ${_int(b.changed) ?? 0} changed · ${_int(b.removed) ?? 0} dropped`;
  });
  return parts.length ? parts.join(" · ") : "0 CSVs differ";
}

export function gapsLine(page) {
  const g = page?.honest_gaps;
  if (Array.isArray(g?.items) && g.items.length) return g.items.map(String).join(" · ");
  if (g && g.known === false && g.why) return String(g.why);
  if (g && typeof g === "object") {
    const bits = Object.entries(g)
      .filter(([k]) => k !== "known")
      .map(([k, v]) => `${k}: ${v}`);
    if (bits.length) return bits.join(" · ");
  }
  return "honest_gaps missing on validation_report";
}

export function ticketLine(page) {
  const t = page?.ticket;
  if (!t) return `${tr("Ticket")} — none`;
  if (t.who_approved) return `${tr("Ticket")} ${t.ticket_id} · ${t.status} · ${tr("approved by")} ${t.who_approved}`;
  if (t.who_denied) return `${tr("Ticket")} ${t.ticket_id} · ${t.status} · ${tr("denied by")} ${t.who_denied}`;
  return `${tr("Ticket")} ${t.ticket_id} · ${t.status} · ${tr("not approved")}`;
}

function _base(key) {
  const k = String(key || "");
  const i = k.lastIndexOf("/");
  return i >= 0 ? k.slice(i + 1) : k;
}

export function outputsLine(page) {
  const rows = Array.isArray(page?.outputs) ? page.outputs : [];
  if (!rows.length) return "";
  const bits = rows
    .filter((r) => r && r.key && !String(r.key).endsWith("/validation_report.json") && !String(r.key).endsWith("/dry_manifest.json"))
    .map((r) => {
      const sha = String(r.sha256 || "").trim();
      return sha ? `${_base(r.key)} sha256=${sha.slice(0, 12)}` : _base(r.key);
    });
  return bits.length ? bits.join(" · ") : "";
}

export function readinessLine(page) {
  const rows = Array.isArray(page?.readiness) ? page.readiness : [];
  const bits = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const metric = String(row.metric || "").trim();
    const value = String(row.value || "").trim();
    if (!metric || !value) continue;
    bits.push(`${metric}=${value}`);
  }
  return bits.join(" · ");
}

export function paintTracePage(host, page, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  host.replaceChildren();
  if (!page) return null;
  host.setAttribute(TRACE_PAGE_ATTR, "1");
  host.style.cssText =
    "margin-top:8px;padding:8px 10px;border:1px solid var(--lux-line, #3a4048);border-radius:6px;font-size:var(--lux-fs-sm, 0.875rem);color:var(--lux-text-2, #b9c1cc);max-width:40rem";
  const title = _el(doc, "p", { "data-trace-title": "1" });
  title.style.cssText = "margin:0 0 6px;font-weight:600;color:var(--lux-text, #e8eaed)";
  title.textContent = tr("Traceability — from the two artefacts, never recomputed.");
  host.appendChild(title);
  if (page.report_pending || !page.source?.report) {
    host.appendChild(_line(doc, "data-trace-pending", tr("No dry-run report yet.")));
  }
  host.appendChild(_line(doc, "data-trace-run", `run ${page.run_id || "—"} · ${page.status || ""}`.trim()));
  host.appendChild(_line(doc, "data-trace-sha", `sha ${page.git_sha || "—"}`));
  host.appendChild(_line(doc, "data-trace-inputs-hash", `inputs ${page.inputs_hash || "—"}`));
  if (page.receipts_note) {
    host.appendChild(_line(doc, "data-trace-receipts", page.receipts_note));
  }
  const expected = Array.isArray(page.expected_outputs) ? page.expected_outputs : [];
  host.appendChild(
    _line(
      doc,
      "data-trace-expected",
      `${tr("Live will write")} (${expected.length}): ${expected.join(" · ") || "—"}`,
    ),
  );
  const hashed = outputsLine(page);
  if (hashed) host.appendChild(_line(doc, "data-trace-outputs", `${tr("Outputs")}: ${hashed}`));
  const ready = readinessLine(page);
  if (ready) host.appendChild(_line(doc, "data-trace-readiness", `${tr("Readiness")}: ${ready}`));
  const yld = page.report_pending ? "" : yieldLine(page);
  if (yld) host.appendChild(_line(doc, "data-trace-yield", yld));
  if (!page.report_pending) {
    host.appendChild(_line(doc, "data-trace-diff", `${tr("Diff vs live")}: ${diffLine(page)}`));
    host.appendChild(_line(doc, "data-trace-gaps", `${tr("Honest gaps")}: ${gapsLine(page)}`));
  }
  host.appendChild(_line(doc, "data-trace-ticket", ticketLine(page)));
  return host;
}

export default {
  TRACE_PAGE_ATTR,
  diffLine,
  gapsLine,
  outputsLine,
  paintTracePage,
  readinessLine,
  ticketLine,
  yieldLine,
};
