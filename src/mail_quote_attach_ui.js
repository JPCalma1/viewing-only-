/**
 * Phase 37 V10 — attach an Accepted Mail-flow reply as a quote on the RFQ it names
 * (POST /v1/vendor-drop/quarantine/{entry}/quote-commit). Operators only; the server
 * refuses a file that is not Accepted or a mail that does not name the RFQ. The operator
 * types what the attachment says; the declared standard stays a claim until verified.
 */
import { tr } from "./i18n.js";
import { detailText } from "./gateway_detail_text.js";
import { pathwayButton } from "./pathway_button.js";

const QUOTE_KINDS = new Set(["quotation", "rfq", "bid", "price_list"]);
export const QUOTE_COMMIT_PATH = (id) => `/v1/vendor-drop/quarantine/${encodeURIComponent(id)}/quote-commit`;

/** Accepted mail files that read as a quote reply. */
export function attachableMailQuotes(entries) {
  return (Array.isArray(entries) ? entries : []).filter((e) =>
    e && e.status === "accepted" && e.source === "catalog-mail" && QUOTE_KINDS.has(String(e.mail?.kind || "")));
}

function input(placeholder, name) {
  const field = document.createElement("input");
  field.type = "text";
  field.name = name;
  field.placeholder = placeholder;
  field.style.cssText = "width:8rem;font-size:var(--lux-fs-xs, 0.8rem)";
  return field;
}

/** RFQ id read from the mail subject when it carries one (po-…); the operator may correct it. */
export function rfqFromSubject(subject) {
  const m = String(subject || "").match(/\bpo-[a-z0-9]{3,}\b/i);
  return m ? m[0] : "";
}

/** W11: a 409 that means "this mail is already on the RFQ" (server check or a reused key). */
export function isAlreadyAttached(status, detail) {
  return status === 409 && /already a quote|Idempotency-Key reused/i.test(String(detail || ""));
}

/** W11: a 409 that means "the same attach is still running" (a client deadline aborted; the server kept working). */
export function isStillAttaching(status, detail) {
  return status === 409 && /still in progress|Idempotency-Key/i.test(String(detail || ""));
}

function newKey(entryId) {
  const c = globalThis.crypto;
  return c && typeof c.randomUUID === "function" ? `mq-${c.randomUUID()}` : `mq-${entryId}-${Math.random().toString(36).slice(2)}`;
}

export function paintMailQuoteAttach(box, entries, fetchFn) {
  const ready = attachableMailQuotes(entries);
  if (!ready.length) return null;
  const section = document.createElement("div");
  section.dataset.mailQuoteAttach = "1";
  section.style.cssText = "margin:6px 0;font-size:var(--lux-fs-xs, 0.8rem)";
  const head = document.createElement("div");
  head.textContent = tr("Accepted mail quotes — attach one to the RFQ it names so it joins the merit comparison.");
  section.appendChild(head);
  for (const entry of ready) {
    const row = document.createElement("div");
    row.dataset.mailQuoteEntry = String(entry.entry_id || "");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:3px 0";
    const label = document.createElement("span");
    label.textContent = `${entry.mail?.sender || entry.work_email || ""} · ${entry.filename || ""}`;
    const f = {
      order_id: input(tr("RFQ id"), "order_id"),
      key_prefix: input(tr("Project path"), "key_prefix"),
      vendor_id: input(tr("Vendor ID"), "vendor_id"),
      unit_price_php: input(tr("Unit price (PHP)"), "unit_price_php"),
      qty: input(tr("Quantity"), "qty"),
      value: input(tr("Meets value (e.g. 60)"), "value"),
      unit: input(tr("Unit (e.g. min)"), "unit"),
      test_standard: input(tr("Test standard (e.g. BS 476-22)"), "test_standard"),
    };
    f.order_id.value = rfqFromSubject(entry.mail?.subject);
    const say = document.createElement("span");
    const door = document.createElement("span");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "step-dec-btn";
    btn.textContent = tr("Attach as quote →");
    // W11: one key per request body — a network retry of the same body replays; a corrected body is a new attempt.
    let sentBody = "";
    let key = "";
    let attached = false;
    btn.addEventListener("click", async () => {
      if (attached) return;
      const v = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, String(el.value || "").trim()]));
      if (!v.order_id || !v.key_prefix || !v.vendor_id || !(Number(v.unit_price_php) > 0)) {
        say.textContent = tr("RFQ id, project path, vendor ID and a unit price are needed.");
        return;
      }
      const reqBody = JSON.stringify({
        key_prefix: v.key_prefix, order_id: v.order_id, vendor_id: v.vendor_id,
        lines: [{ unit_price_php: Number(v.unit_price_php), qty: Number(v.qty) || 0 }],
        declared_requirement: { value: v.value, unit: v.unit, test_standard: v.test_standard },
      });
      if (reqBody !== sentBody) { sentBody = reqBody; key = newKey(entry.entry_id); }
      btn.disabled = true;
      door.replaceChildren();
      try {
        const r = await fetchFn(QUOTE_COMMIT_PATH(entry.entry_id), {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body: reqBody,
        });
        const body = await r.json().catch(() => ({}));
        const detail = detailText(body?.detail) || `HTTP ${r.status}`;
        if (r.ok) {
          const qid = String(body?.quote?.quote_id || "");
          attached = true;
          btn.textContent = `${tr("Attached as")} ${qid}`.trim();
          say.textContent = `${tr("Attached as quote")} ${qid} — ${tr("it is a claim until an approver verifies it.")}`;
        } else if (isAlreadyAttached(r.status, detail)) {
          attached = true;
          btn.textContent = tr("Already attached");
          say.textContent = tr("This mail is already a quote on {rfq}. Correct a wrong price through the vendor's own quote or a new mail reply.")
            .replace("{rfq}", v.order_id);
          door.appendChild(pathwayButton("Open Purchase Orders →", { id: "procurement" }, { quiet: true }));
        } else if (isStillAttaching(r.status, detail)) {
          // Same body keeps the same key, so the next click replays the saved result.
          say.textContent = tr("Still attaching — wait a moment, then try again.");
        } else {
          say.textContent = `${tr("Not attached:")} ${detail}`;
        }
      } catch (e) {
        say.textContent = `${tr("Not attached:")} ${String((e && e.message) || e)}`;
      } finally {
        btn.disabled = attached;
      }
    });
    row.append(label, ...Object.values(f), btn, say, door);
    section.appendChild(row);
  }
  box.appendChild(section);
  return section;
}

export default { attachableMailQuotes, isAlreadyAttached, isStillAttaching, paintMailQuoteAttach, rfqFromSubject };
