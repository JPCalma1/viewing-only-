/**
 * Phase 38 W8 — "Your open RFQs" for a bound vendor (GET /v1/vendors/me/rfqs).
 *
 * The server lists only open RFQs addressed to this vendor, with the project path
 * each lives under. "Quote this RFQ" hands that RFQ to the quote form prefilled, so a
 * vendor never hunts for a storage prefix. Records the server could not read are
 * said as a count, never as an empty list.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { detailText } from "./gateway_detail_text.js";

/** GET /v1/vendors/me/rfqs → { rfqs, unread, truncated }; a refusal throws with its status. */
export async function fetchMyRfqs() {
  const { bidScopedFetch } = await import("./bid_scoped_fetch.js");
  const r = await bidScopedFetch("/v1/vendors/me/rfqs", { method: "GET" }, "");
  const said = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(detailText(said?.detail) || `HTTP ${r.status}`), { status: r.status });
  return said;
}

function _line(text, muted = false) {
  const div = document.createElement("div");
  div.style.cssText = `font-size:var(--lux-fs-xs, 0.8rem);margin:4px 0;${muted ? "color:var(--lux-text-muted,#9aa0a6);" : ""}`;
  div.textContent = text;
  return div;
}

function _refusal(e) {
  const said = String(e?.message || e || "");
  if (e?.status === 404 && /procurement disabled/i.test(said)) {
    return tr("Purchase orders are off on this site, so no RFQ can be listed. Ask an MDCC admin.");
  }
  return `${tr("Your RFQs did not load")}: ${said}`;
}

/**
 * @param {{
 *   fetchRfqs?: () => Promise<{ rfqs?: object[], unread?: number, truncated?: boolean }>,
 *   onQuote: (rfq: object) => void,
 * }} opts
 * @returns {HTMLElement}
 */
export function buildVendorRfqList(opts) {
  const fetchRfqs = opts.fetchRfqs || fetchMyRfqs;
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-rfq-list";
  const header = document.createElement("h3");
  header.textContent = tr("Your open RFQs");
  header.style.cssText = "margin:0 0 8px 0;font-size:var(--lux-fs-sm, 0.875rem);font-weight:600;";
  section.appendChild(header);
  const body = document.createElement("div");
  body.appendChild(_line(tr("Loading…"), true));
  section.appendChild(body);

  void (async () => {
    try {
      const got = await fetchRfqs();
      const rfqs = Array.isArray(got?.rfqs) ? got.rfqs : [];
      const unread = Number(got?.unread) || 0;
      body.replaceChildren();
      for (const rfq of rfqs) {
        const row = document.createElement("div");
        row.className = "vendor-rfq-row";
        row.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0;";
        const lines = Array.isArray(rfq.lines) ? rfq.lines : [];
        const what = lines.map((ln) => String(ln?.description || "").trim()).filter(Boolean).slice(0, 2).join(", ");
        row.appendChild(_line(`${rfq.order_id} · ${lines.length} ${tr("line(s)")}${what ? ` · ${what}` : ""}`));
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "step-dec-btn";
        btn.textContent = tr("Quote this RFQ");
        btn.addEventListener("click", () => opts.onQuote(rfq));
        row.appendChild(btn);
        body.appendChild(row);
      }
      if (unread > 0) body.appendChild(_line(`${unread} ${tr("RFQ records could not be read — the list may be incomplete.")}`));
      if (got?.truncated) body.appendChild(_line(tr("Only part of the RFQ store was read — the list may be incomplete.")));
      if (!rfqs.length && !unread && !got?.truncated) {
        body.appendChild(_line(tr("No open RFQs addressed to you yet. When MDCC sends you one, it shows here."), true));
      }
    } catch (e) {
      body.replaceChildren(_line(_refusal(e)));
      body.appendChild(_line(tr("You can still type the RFQ id in the quote form below."), true));
      body.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
    }
  })();
  return section;
}

export default { buildVendorRfqList, fetchMyRfqs };
