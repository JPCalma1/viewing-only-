/**
 * See paints the vendor reading on the volume chip — look-only.
 * import() from viewer_climb_volume. Never vendor geometry. Never a yank.
 * Lab stays lab.
 */

export const SEE_VENDOR_ATTR = "data-see-volume-vendor";
export const SEE_VENDOR_LAB_ATTR = "data-see-volume-vendor-lab";
export const SEE_VENDOR_ENVELOPE_ATTR = "data-see-volume-vendor-envelope";

const DROP = [SEE_VENDOR_ATTR, SEE_VENDOR_LAB_ATTR, SEE_VENDOR_ENVELOPE_ATTR];

function _clear(el) {
  for (const attr of DROP) el.removeAttribute(attr);
  return el;
}

/**
 * @param {{ code?: string, skus?: number, fits?: number, step?: number }|null|undefined} row
 */
export function vendorSeeLine(row) {
  const code = String((row && row.code) || "").trim();
  const skus = Number((row && row.skus) || 0);
  const fits = Number((row && row.fits) || 0);
  const step = Number((row && row.step) || 0);
  if (!code || skus <= 0 || /%/.test(code)) return "";
  const word = skus === 1 ? "SKU" : "SKUs";
  return `${skus} ${word} could fill ${code} · ${fits} fits · ${step} STEP`;
}

function _rowsOnVolumes(volumes) {
  const nodes = volumes && Array.isArray(volumes.nodes) ? volumes.nodes : [];
  const rows = [];
  let envelopeUnread = false;
  for (const node of nodes) {
    if (!node || typeof node !== "object" || String(node.kind || "") === "layout") continue;
    const vendor = node.vendor && typeof node.vendor === "object" ? node.vendor : null;
    for (const raw of vendor && Array.isArray(vendor.rows) ? vendor.rows : []) {
      if (raw && typeof raw === "object") rows.push(raw);
    }
    for (const key of Array.isArray(node.vendor_key) ? node.vendor_key : []) {
      const env = key && key.envelope;
      if (env === "unread" || (key && String(key.say || "") === "envelope unread")) {
        envelopeUnread = true;
      }
    }
  }
  return { rows, envelopeUnread };
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {object|null|undefined} volumes
 */
export function paintSeeVendor(el, volumes) {
  if (!el) return el;
  const { rows, envelopeUnread } = _rowsOnVolumes(volumes);
  const lines = [];
  const seen = new Set();
  for (const row of rows) {
    const line = vendorSeeLine(row);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  if (!lines.length) {
    _clear(el);
    if (envelopeUnread) el.setAttribute(SEE_VENDOR_ENVELOPE_ATTR, "unread");
    return el;
  }
  el.setAttribute(SEE_VENDOR_ATTR, lines.join(" · "));
  el.setAttribute(SEE_VENDOR_LAB_ATTR, "1");
  if (envelopeUnread) el.setAttribute(SEE_VENDOR_ENVELOPE_ATTR, "unread");
  else el.removeAttribute(SEE_VENDOR_ENVELOPE_ATTR);
  return el;
}

export default { paintSeeVendor, vendorSeeLine };
