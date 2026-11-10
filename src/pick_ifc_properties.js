/**
 * Phase 36 J10 — IFC property sets on the picked component, cited to the model (WAY_FORWARD §36b).
 *
 * xeokit keeps an IFC object's property sets on its MetaObject when the XKT carries them. The pick handler
 * passes a bounded summary (never the raw metadata); the inspector paints it, cited "IFC · <set>". A model
 * that carries none says so; a pick with no metadata object (glTF/STEP preview) paints nothing — no guess.
 */
import { tr } from "./i18n.js";

const MAX_ROWS = 8;
const text = (v) => String(v ?? "").trim();

/** A bounded, plain summary of a MetaObject's property sets, or null when there is no metadata object. */
export function ifcPropertiesOf(metaObject, limit = MAX_ROWS) {
  if (!metaObject || typeof metaObject !== "object") return null;
  const rows = [];
  for (const set of Array.isArray(metaObject.propertySets) ? metaObject.propertySets : []) {
    for (const prop of Array.isArray(set?.properties) ? set.properties : []) {
      const name = text(prop?.name);
      const value = text(prop?.value);
      if (name && value) rows.push({ set: text(set?.name) || "IFC", name, value });
      if (rows.length >= limit) return rows;
    }
  }
  return rows;
}

/** Paint the summary under the inspector. ``null`` (no metadata object) paints nothing. */
export function paintIfcProperties(host, rows, doc) {
  if (!host || !doc || !Array.isArray(rows)) return;
  const block = doc.createElement("div");
  block.dataset.panesPickIfc = rows.length ? String(rows.length) : "none";
  if (!rows.length) {
    block.textContent = tr("IFC properties: none carried by this model.");
  } else {
    for (const row of rows) {
      const line = doc.createElement("span");
      line.textContent = `${row.name}: ${row.value} · IFC · ${row.set}`;
      block.append(line);
    }
  }
  host.append(block);
}

export default { ifcPropertiesOf, paintIfcProperties };
