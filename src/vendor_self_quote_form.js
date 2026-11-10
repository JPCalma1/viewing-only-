/**
 * Phase 37 V9 — a bound vendor quotes an RFQ and declares what the reply meets
 * (POST /v1/vendors/me/quotes; MERIT_ENGINEERING.md M2). The declared value · unit ·
 * test standard makes the reply comparable on Decide without staff typing; it stays
 * a claim until an approver verifies it against evidence.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { detailText } from "./gateway_detail_text.js";

function _field(section, placeholder, name, type = "text") {
  const input = document.createElement("input");
  input.type = type;
  input.name = name;
  input.className = "vcat-input";
  input.placeholder = placeholder;
  input.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:6px;";
  section.appendChild(input);
  return input;
}

/** The request body from the form's values; null names what is missing. */
export function quoteBody(v) {
  const s = (k) => String(v[k] ?? "").trim();
  const price = Number(s("unit_price_php"));
  // W8: the project path is never typed — it comes from "Your open RFQs", or the server resolves it.
  if (s("order_id").length < 3) return { missing: tr("Give the RFQ id from your RFQ, or pick it from Your open RFQs.") };
  if (!(price > 0)) return { missing: tr("Give a unit price for the line you quote.") };
  const lead = s("lead_time_days") ? Number(s("lead_time_days")) : null;
  if (lead !== null && !(Number.isInteger(lead) && lead >= 0)) return { missing: tr("Give the lead time in whole days.") };
  const declared = { value: s("value"), unit: s("unit"), test_standard: s("test_standard") };
  return {
    body: {
      order_id: s("order_id"),
      key_prefix: s("key_prefix"),
      lines: [{ line_id: s("line_id"), description: s("description"), unit_price_php: price,
        qty: Number(s("qty")) || 0, lead_time_days: lead }],
      notes: s("notes"),
      declared_requirement: Object.values(declared).some(Boolean) ? declared : {},
    },
  };
}

async function _submit(body, key) {
  const { bidScopedFetch } = await import("./bid_scoped_fetch.js");
  const r = await bidScopedFetch("/v1/vendors/me/quotes", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  }, () => body.key_prefix);
  const said = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(detailText(said?.detail) || `HTTP ${r.status}`), { status: r.status });
  return said;
}

/**
 * Each refusal names its own cause and door (W10): only an unbound vendor is sent to
 * Register; a wrong RFQ id focuses that field; missing accreditation opens Help.
 */
function _sayRefusal(e, status, doors, orderInput) {
  const said = String(e?.message || e || "");
  if (e?.status === 404 && /no vendor linked|vendor profile not found/i.test(said)) {
    status.textContent = `${tr("Quote not sent")}: ${said}`;
    doors.appendChild(pathwayButton(tr("Register as vendor →"), { id: "vendor_self_register" }));
  } else if (e?.status === 404 && /rfq not found/i.test(said)) {
    status.textContent = `${tr("Quote not sent")}: ${tr("Check the RFQ id on your RFQ, or pick it from Your open RFQs.")}`;
    orderInput.focus();
  } else if (e?.status === 403 && /not accredited/i.test(said)) {
    const acc = /\(status:\s*([^)]+)\)/i.exec(said)?.[1] || tr("not read");
    status.textContent = `${tr("Quote not sent")}: ${tr("Your vendor account needs accreditation by an MDCC admin before you can quote")} (${tr("accreditation status")}: ${acc}).`;
    doors.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
  } else {
    status.textContent = `${tr("Quote not sent")}: ${said}`;
  }
}

/**
 * @param {{
 *   submit?: (body: object) => Promise<object>,
 *   prefill?: { order_id?: string, key_prefix?: string, line_id?: string, description?: string, qty?: number },
 * }} [opts]
 * @returns {HTMLElement}
 */
export function buildSelfQuoteSection(opts = {}) {
  const submit = opts.submit || _submit;
  // One key per quote attempt: a retry after a network error replays; a sent quote mints the next.
  let quoteKey = crypto.randomUUID();
  const section = document.createElement("div");
  section.className = "vendor-dashboard-section vendor-quote-form";
  section.id = "quote-rfq";

  const header = document.createElement("h3");
  header.textContent = tr("Quote an RFQ");
  header.style.cssText = "margin:0 0 8px 0;font-size:var(--lux-fs-sm, 0.875rem);font-weight:600;";
  section.appendChild(header);
  const hint = document.createElement("div");
  hint.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);color:var(--lux-text-muted,#9aa0a6);margin-bottom:8px;";
  hint.textContent = tr("Say what your offer meets — value, unit and the test standard. It is compared as a claim until the buyer checks your evidence.");
  section.appendChild(hint);

  const f = {
    order_id: _field(section, tr("RFQ id (from the RFQ)"), "order_id"),
    key_prefix: _field(section, tr("Project path (filled from Your open RFQs)"), "key_prefix"),
    line_id: _field(section, tr("RFQ line id (optional)"), "line_id"),
    description: _field(section, tr("What you offer"), "description"),
    qty: _field(section, tr("Quantity"), "qty", "number"),
    unit_price_php: _field(section, tr("Unit price (PHP)"), "unit_price_php", "number"),
    lead_time_days: _field(section, tr("Lead time (days)"), "lead_time_days", "number"),
    value: _field(section, tr("Meets value (e.g. 60)"), "value"),
    unit: _field(section, tr("Unit (e.g. min)"), "unit"),
    test_standard: _field(section, tr("Test standard (e.g. BS 476-22)"), "test_standard"),
    notes: _field(section, tr("Notes"), "notes"),
  };

  f.key_prefix.readOnly = true;
  for (const [k, v] of Object.entries(opts.prefill || {})) {
    if (f[k] && v != null && v !== "") f[k].value = String(v);
  }
  // A prefilled project path belongs to the prefilled RFQ only: a different id lets the server resolve it.
  const prefilledId = String(opts.prefill?.order_id ?? "");
  const prefilledPrefix = f.key_prefix.value;
  f.order_id.addEventListener("input", () => {
    f.key_prefix.value = f.order_id.value.trim() === prefilledId ? prefilledPrefix : "";
  });
  f.lead_time_days.step = "1";
  f.lead_time_days.min = "0";

  const status = document.createElement("div");
  status.className = "vendor-quote-status";
  status.style.cssText = "font-size:var(--lux-fs-xs, 0.8rem);margin:4px 0 8px;min-height:1.2em;";
  section.appendChild(status);
  const doors = document.createElement("div");
  doors.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "step-dec-btn step-dec-btn-approve";
  btn.textContent = tr("Send quote");
  btn.addEventListener("click", () => {
    doors.replaceChildren();
    const values = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
    const { body, missing } = quoteBody(values);
    if (!body) {
      status.textContent = missing;
      return;
    }
    btn.disabled = true;
    status.textContent = tr("Sending…");
    void (async () => {
      try {
        const got = await submit(body, quoteKey);
        quoteKey = crypto.randomUUID();
        status.textContent = body.declared_requirement.test_standard
          ? `${tr("Quote sent")} (${got?.quote_id || "?"}). ${tr("Your declared standard is shown to the buyer as a claim.")}`
          : `${tr("Quote sent")} (${got?.quote_id || "?"}). ${tr("No test standard declared — the buyer cannot compare it on merit.")}`;
      } catch (e) {
        _sayRefusal(e, status, doors, f.order_id);
      } finally {
        btn.disabled = false;
      }
    })();
  });
  section.appendChild(btn);
  section.appendChild(doors);
  return section;
}

export default { buildSelfQuoteSection, quoteBody };
