/**
 * Cross-vendor equivalence block on a vendor's detail (RCD_VACUUM.md, vendor goal).
 *
 * Reads GET /v1/vendors/{id}/equivalents: for each item this vendor lists,
 * which other vendors carry a match and what each has (their own price · lead
 * time · validity). Lazy — the block is a <details> that fetches on first
 * open, so a catalogue with 400 items costs nothing until someone asks.
 * Every match names its basis; nothing is awarded, nothing is ranked as a
 * recommendation. A failed read says so; an empty comparison says why.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { tr } from "./i18n.js";

async function _gatewayJson(path) {
  const auth = await resolveGatewayAuth();
  if (!auth?.configured) throw new Error("gateway not configured");
  const r = await fetchWithDeadline(String(auth.gatewayUrl || "").replace(/\/+$/, "") + path, {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** @param {string} vendorId @param {{ gatewayJson?: Function }} [opts] */
export async function fetchEquivalents(vendorId, opts = {}) {
  const gw = typeof opts.gatewayJson === "function" ? opts.gatewayJson : _gatewayJson;
  return gw(`/v1/vendors/${encodeURIComponent(String(vendorId || ""))}/equivalents`);
}

function _money(av) {
  if (!av) return "";
  const price = av.unit_price != null && av.unit_price !== "" ? `${av.currency || ""} ${av.unit_price}`.trim() : tr("no price on the row");
  const uom = av.uom ? `/${av.uom}` : "";
  const lead = av.lead_time_days != null && av.lead_time_days !== "" ? ` · ${tr("{n} d lead").replace("{n}", String(av.lead_time_days))}` : "";
  return `${price}${uom}${lead}`;
}

/**
 * Paint the result into `body`. Exported for tests.
 * @param {HTMLElement} body
 * @param {{ line: string, items: Array<{ sku: string, description: string, matches: Array<any> }>, summary: any }} data
 */
function _paintUnproven(body, items) {
  const leftover = (Array.isArray(items) ? items : []).filter((it) => it.unproven);
  if (!leftover.length) return;
  const doc = body.ownerDocument || document;
  const p = doc.createElement("p");
  p.dataset.vendorEquivUnproven = "1";
  p.className = "vcat-hint";
  p.textContent = leftover.map((it) => it.sku).filter(Boolean).join(" · ");
  body.appendChild(p);
}

export function paintEquivalents(body, data) {
  body.replaceChildren();
  const doc = body.ownerDocument || document;
  const line = doc.createElement("p");
  line.dataset.vendorEquivLine = "1";
  line.className = "vcat-hint";
  line.textContent = String(data?.line || "");
  body.appendChild(line);
  const items = Array.isArray(data?.items) ? data.items : [];
  const withMatch = items.filter((it) => Array.isArray(it.matches) && it.matches.length);
  if (!withMatch.length) {
    _paintUnproven(body, items);
    return body;
  }
  const table = doc.createElement("table");
  table.className = "versions-table";
  table.style.cssText = "width:100%;font-size:var(--lux-fs-sm, 0.875rem)";
  const thead = doc.createElement("thead");
  const hr = doc.createElement("tr");
  for (const h of [tr("This vendor lists"), tr("Also at"), tr("Their item"), tr("Basis"), tr("They have")]) {
    const th = doc.createElement("th");
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = doc.createElement("tbody");
  for (const it of withMatch.slice(0, 60)) {
    for (const [i, m] of it.matches.entries()) {
      const trEl = doc.createElement("tr");
      trEl.dataset.vendorEquivRow = `${it.sku}:${m.vendor_id}`;
      const cells = [
        i === 0 ? `${it.sku} — ${it.description}` : "",
        m.vendor_id,
        `${m.sku} — ${m.description}`,
        Array.isArray(m.basis) ? m.basis.join(" · ") : "",
        _money(m.availability),
      ];
      for (const c of cells) {
        const td = doc.createElement("td");
        td.textContent = c;
        trEl.appendChild(td);
      }
      tbody.appendChild(trEl);
    }
  }
  table.appendChild(tbody);
  body.appendChild(table);
  _paintUnproven(body, items);
  const note = doc.createElement("p");
  note.className = "vcat-hint";
  note.textContent = tr("A reading over ingested catalogues — each match names its basis; prices and lead times are the other vendor's own row. Nothing is awarded.");
  body.appendChild(note);
  return body;
}

/**
 * The lazy <details> block for a vendor's detail card.
 * @param {string} vendorId
 * @param {{ gatewayJson?: Function, document?: Document }} [deps]
 */
export function buildEquivalenceBlock(vendorId, deps = {}) {
  const doc = deps.document || document;
  const wrap = doc.createElement("details");
  wrap.className = "vcat-form vcat-equivalents";
  wrap.dataset.vendorEquivalents = String(vendorId || "");
  const summary = doc.createElement("summary");
  summary.textContent = tr("Also available from other vendors →");
  summary.title = tr("For each item this vendor lists: which other ingested catalogues carry a match, and what they have.");
  wrap.appendChild(summary);
  const body = doc.createElement("div");
  body.dataset.vendorEquivBody = "1";
  wrap.appendChild(body);
  let loaded = false;
  wrap.addEventListener("toggle", async () => {
    if (!wrap.open || loaded) return;
    loaded = true;
    body.textContent = tr("Comparing catalogues…");
    try {
      paintEquivalents(body, await fetchEquivalents(vendorId, { gatewayJson: deps.gatewayJson }));
    } catch (e) {
      loaded = false;
      body.textContent = `${tr("Could not compare catalogues")} — ${String(e?.message || e)}. ${tr("Open the block again to retry.")}`;
    }
  });
  return wrap;
}

export default { buildEquivalenceBlock, fetchEquivalents, paintEquivalents };
