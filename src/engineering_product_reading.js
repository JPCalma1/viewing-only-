/**
 * Product-only reading for the Engineering Library (UX PUSH 3).
 *
 * A declared catalog product rendered as an expanded JSON dump made the
 * operator decode the evidence by hand. This helper renders the same
 * supplied facts as structured readings: supplier, product identity and
 * catalog revision; engineering property with its exact declared value;
 * price, currency, unit of measure and validity; recorded lead time and
 * fabrication processes; source provenance and the available component
 * files. Every declared field stays visible — a supplier who declares a
 * property two ways sees both readings, never a silently chosen one — and
 * an absent field says "Not recorded". The complete technical record
 * (exact bytes) stays available behind a closed disclosure, and catalog
 * membership never reads as project suitability: that line stays on the
 * face next to the case hand-off.
 *
 * Ownership: product presentation only. The project case face
 * (engineering_library_case_face.js), the PS/supply controls
 * (engineering_library_supply.js) and the library selection/client/model
 * logic stay with their current owners. Reads only — this module never
 * fetches, writes, or starts work.
 */
import { tr } from "./i18n.js";
import { safeLibraryUrl } from "./engineering_library_model.js";

function node(parent, tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  parent.append(el);
  return el;
}

/** Exact supplied value as readable text: absent → "Not recorded". */
export function readingValue(value) {
  if (value == null) return tr("Not recorded");
  if (typeof value === "string") return value.trim() ? value : tr("Not recorded");
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.length ? value.map(readingValue).join(" · ") : tr("Not recorded");
  }
  const entries = Object.entries(value);
  return entries.length
    ? entries.map(([k, v]) => `${k}: ${readingValue(v)}`).join(" · ")
    : tr("Not recorded");
}

function readingSection(host, label, marker) {
  const section = document.createElement("section");
  section.className = "elib-reading";
  section.dataset.libraryReading = marker;
  node(section, "h5", tr(label));
  host.append(section);
  return section;
}

function rowsDiv(section) {
  const rows = document.createElement("div");
  rows.className = "elib-rows";
  section.append(rows);
  return rows;
}

function row(rows, label, value) {
  const line = document.createElement("div");
  line.className = "elib-row";
  const key = node(line, "span", label);
  key.className = "elib-row-key";
  const val = node(line, "span", value);
  val.className = "elib-row-val";
  rows.append(line);
  return line;
}

/** Engineering properties: property → exact declared value, every declaration visible. */
function propertiesTable(host, specs) {
  const table = document.createElement("table");
  table.className = "elib-properties";
  const headRow = document.createElement("tr");
  node(headRow, "th", tr("Property"));
  node(headRow, "th", tr("Value"));
  table.append(document.createElement("thead"));
  table.firstChild.append(headRow);
  const body = document.createElement("tbody");
  const entries = specs && typeof specs === "object" ? Object.entries(specs) : [];
  if (!entries.length) {
    const line = document.createElement("tr");
    const cell = node(line, "td", tr("Not recorded"));
    cell.colSpan = 2;
    body.append(line);
  } else {
    for (const [name, value] of entries) {
      // A property declared several ways keeps every declaration visible.
      for (const one of Array.isArray(value) ? value : [value]) {
        const line = document.createElement("tr");
        node(line, "th", String(name));
        node(line, "td", readingValue(one));
        body.append(line);
      }
    }
  }
  table.append(body);
  host.append(table);
  return table;
}

/**
 * Paint the structured product reading into `host` (same contract as the
 * previous JSON-dump face: replaces children, reads only).
 *
 * @param {HTMLElement} host
 * @param {object} profile vendor record: vendor_id, catalog_revision, declared_processes
 * @param {object} product declared catalog product: sku, description, specs,
 *   unit_price, currency, uom, price_valid_until, lead_time_days,
 *   provenance, media
 */
export function paintProductReading(host, profile, product) {
  host.replaceChildren();
  node(host, "h4", product.description || product.sku);
  node(host, "p", tr("Supplier declaration — project suitability is not established."));

  const identity = readingSection(host, "Catalog identity", "identity");
  const identityRows = rowsDiv(identity);
  row(identityRows, tr("Supplier"), readingValue(profile.vendor_id));
  row(identityRows, tr("Product"), readingValue(product.sku));
  row(identityRows, tr("Catalog revision"), readingValue(profile.catalog_revision));

  const engineering = readingSection(host, "Declared engineering properties", "properties");
  propertiesTable(engineering, product.specs);

  const commercial = readingSection(host, "Declared commercial basis", "commercial");
  const commercialRows = rowsDiv(commercial);
  row(commercialRows, tr("Price"), readingValue(product.unit_price));
  row(commercialRows, tr("Currency"), readingValue(product.currency));
  row(commercialRows, tr("Unit of measure"), readingValue(product.uom));
  row(commercialRows, tr("Valid until"), readingValue(product.price_valid_until));
  const leadDays = product.lead_time_days;
  row(
    commercialRows,
    tr("Lead time"),
    leadDays == null
      ? tr("Not recorded")
      : typeof leadDays === "number" && Number.isFinite(leadDays)
        ? `${leadDays} ${tr("days")}`
        : String(leadDays),
  );

  const fabrication = readingSection(host, "Declared fabrication processes", "fabrication");
  const processes = Array.isArray(profile.declared_processes) ? profile.declared_processes : [];
  if (!processes.length) node(fabrication, "p", tr("Not recorded"));
  else {
    const list = document.createElement("ul");
    list.className = "elib-list";
    for (const process of processes) node(list, "li", readingValue(process));
    fabrication.append(list);
  }

  const provenance = readingSection(host, "Source provenance", "provenance");
  const provenanceRows = rowsDiv(provenance);
  const source = product.provenance && typeof product.provenance === "object" ? product.provenance : null;
  if (!source || !Object.keys(source).length) {
    row(provenanceRows, tr("Source provenance"), tr("Not recorded"));
  } else {
    for (const [key, value] of Object.entries(source)) {
      if (key === "web_url") continue; // rendered as the link row below
      row(provenanceRows, key, readingValue(value));
    }
  }
  const webUrl = safeLibraryUrl(source?.web_url);
  if (webUrl) {
    const link = node(provenance, "a", tr("Open supplier source"));
    link.href = webUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } else if (source?.web_url != null) {
    // Unsafe or non-http source: keep the exact supplied value visible, never clickable.
    row(provenanceRows, "web_url", String(source.web_url));
  }

  const files = document.createElement("section");
  files.dataset.libraryReading = "files";
  node(files, "h5", tr("Component files"));
  const media = Array.isArray(product.media) ? product.media : [];
  if (!media.length) node(files, "p", tr("Not recorded"));
  for (const item of media) {
    node(files, "p", item.object_key || item.kind || tr("Component file"));
    const href = safeLibraryUrl(item.url);
    if (href) {
      const link = node(files, "a", tr("Open source file"));
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    } else {
      node(files, "p", tr("File link unavailable. Refresh the catalog or open Vendors."));
    }
    if (item.envelope_mm && typeof item.envelope_mm === "object" && Object.keys(item.envelope_mm).length) {
      const envelope = document.createElement("details");
      envelope.className = "elib-envelope";
      node(envelope, "summary", tr("Recorded geometry envelope"));
      const envelopeRows = rowsDiv(envelope);
      for (const [key, value] of Object.entries(item.envelope_mm)) row(envelopeRows, key, readingValue(value));
      files.append(envelope);
    }
  }
  host.append(files);

  // Full technical metadata stays available through disclosure — closed by default.
  const raw = document.createElement("details");
  raw.className = "elib-raw";
  raw.dataset.libraryReading = "raw";
  node(raw, "summary", tr("Full technical record"));
  const pre = node(
    raw,
    "pre",
    JSON.stringify(
      { vendor_id: profile?.vendor_id ?? null, catalog_revision: profile?.catalog_revision ?? null, product: product ?? null },
      null,
      2,
    ),
  );
  pre.className = "elib-raw-body";
  host.append(raw);

  node(host, "p", tr("Interfaces, project methods and acceptance belong to the selected project case below. Catalog membership does not qualify a precedent."));
}