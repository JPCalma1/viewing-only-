import { isBidMoved } from "./bid_scoped_fetch.js";
import { tr } from "./i18n.js";
import { normalizeBidPrefix } from "./bid_prefix.js";
import { fetchComponentFamiliesForPrefix } from "./component_families_read.js";
import { makeButton } from "./ui/buttons.js";

function familyState(record) {
  return String(record?.state ?? "").trim().toLowerCase() === "approved" ? "approved" : "draft";
}

function retryButton(button) {
  const label = tr("Retry promote");
  button.textContent = label;
  button.setAttribute("aria-label", label);
}

function verdictText(reading) {
  const verdict = String(reading?.verdict || "");
  const label = String(reading?.vendor_id || "").trim();
  const sku = String(reading?.sku || "").trim();
  const who = [label, sku].filter(Boolean).join(" · ") || tr("Vendor SKU");
  if (verdict === "compatible") {
    return `${who} — ${tr("compatible")}`;
  }
  if (verdict === "needs_reengineering") {
    const mismatch = (reading.mismatched_attributes || []).join(", ");
    return mismatch
      ? `${who} — ${tr("needs reengineering")} (${mismatch})`
      : `${who} — ${tr("needs reengineering")}`;
  }
  const missing = (reading?.missing_fields || []).join(", ");
  return missing
    ? `${who} — ${tr("conditions unread")} (${missing})`
    : `${who} — ${tr("conditions unread")}`;
}

function paintVendorFit(card, family, doc) {
  const fit = family?.vendor_fit;
  const readings = Array.isArray(fit?.readings) ? fit.readings : [];
  if (!readings.length) return;
  const block = doc.createElement("div");
  block.dataset.familyVendorFit = "";
  for (const reading of readings.slice(0, 5)) {
    const row = doc.createElement("div");
    row.dataset.familyFit = String(reading?.verdict || "");
    row.textContent = verdictText(reading);
    block.appendChild(row);
  }
  card.appendChild(block);
}

export function familyCardLine(record) {
  const label = String(record?.label || "").trim();
  if (familyState(record) === "approved") {
    const who = String(record?.approved_by || "").trim();
    return who
      ? tr("In Parts Bank · approved by {who}").replace("{who}", who)
      : tr("In Parts Bank · approved");
  }
  return `${tr("Candidate family")}: ${label}`;
}

function paintFamilyCard(card, record, ctx, cards) {
  const doc = ctx.doc || card.ownerDocument;
  const family = { ...record, state: familyState(record) };
  card.replaceChildren();
  card.dataset.familyCard = String(family.family_id || "");

  const line = doc.createElement("span");
  line.textContent = familyCardLine(family);
  card.appendChild(line);

  paintVendorFit(card, family, doc);

  const said = doc.createElement("span");
  said.dataset.familySaid = "";
  card.appendChild(said);

  const drafted = String(family?.draft_rfq?.order_id || "").trim();
  if (ctx.canOperate) {
    if (drafted) {
      const done = doc.createElement("span");
      done.textContent = tr("RFQ {id} drafted — open Procurement to finish.").replace("{id}", drafted);
      card.appendChild(done);
    } else if (Array.isArray(family.members) && family.members.length) {
      let rfqButton = makeButton({
        document: doc,
        label: tr("Draft RFQ for Family →"),
        onClick: async (event) => {
          event.stopPropagation();
          if (rfqButton.disabled) return;
          rfqButton.disabled = true;
          try {
            ctx.setStatus?.(tr("Drafting RFQ…"));
            const requestId = globalThis.crypto?.randomUUID?.() || Date.now();
            const response = await ctx.fetcher("/v1/component-families/draft-rfq", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": `family-draft-rfq-${family.family_id}-${requestId}`,
              },
              body: JSON.stringify({
                key_prefix: String(ctx.prefix || ""),
                family_id: String(family.family_id || ""),
              }),
            });
            let payload = {};
            try {
              payload = await response.json();
            } catch {
              payload = {};
            }
            const detail = String(payload?.detail || "");
            const orderId = String(payload?.order?.order_id || "").trim();
            if (response.ok && orderId) {
              const message = tr("Draft RFQ {id} — open Procurement to finish.").replace("{id}", orderId);
              said.textContent = message;
              ctx.setStatus?.(message, "ok");
              return; // button stays disabled: the family now has a draft order
            }
            if (response.status === 401 || response.status === 403) {
              said.textContent = tr("Draft RFQ needs an operator role on this project — sign in again or ask an admin to grant it.");
            } else {
              said.textContent = `${tr("Draft RFQ failed")}: ${detail || tr("unknown error")}`;
            }
          } catch (error) {
            if (!isBidMoved(error)) {
              said.textContent = `${tr("Draft RFQ failed")}: ${error?.message || String(error || "") || tr("unknown error")}`;
            }
          }
          rfqButton.disabled = false;
        },
      });
      if (rfqButton) {
        rfqButton.dataset.familyDraftRfq = family.family_id;
        card.appendChild(rfqButton);
      }
    }
  }

  let button = null;
  if (family.state === "draft" && ctx.canApprove) {
    button = makeButton({
      document: doc,
      label: tr("Promote to Parts Bank →"),
      onClick: async (event) => {
        event.stopPropagation();
        if (button.disabled) return;
        const locked = [...cards.querySelectorAll("[data-family-promote]")];
        const entryIds = new Set(
          (Array.isArray(family.members) ? family.members : [])
            .map((member) => String(member?.entry_id || "").trim())
            .filter(Boolean),
        );
        const docForRows = ctx.doc || card.ownerDocument;
        for (const row of docForRows.querySelectorAll("[data-decision-entry]")) {
          if (!entryIds.has(String(row.dataset.decisionEntry || ""))) continue;
          locked.push(...row.querySelectorAll(
            "[data-ds-inline], [data-precedent-apply], .po-order-detail .step-dec-btn",
          ));
        }
        for (const control of locked) control.disabled = true;
        try {
          ctx.setStatus?.(tr("Promoting family…"));
          const encPrefix = String(ctx.prefix || "").split("/").map(encodeURIComponent).join("/");
          const requestId = globalThis.crypto?.randomUUID?.() || Date.now();
          const response = await ctx.fetcher(
            `/v1/bids/${encPrefix}/families/${encodeURIComponent(family.family_id)}/promote`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": `family-promote-${family.family_id}-${requestId}`,
              },
              body: JSON.stringify({ note: "" }),
            },
          );
          let payload = {};
          try {
            payload = await response.json();
          } catch {
            payload = {};
          }
          const detail = String(payload?.detail || "");
          if (response.ok && (payload?.promoted === true || payload?.why === "already_approved")) {
            const promoted = payload?.promoted === true;
            const approved = payload?.family && typeof payload.family === "object"
              ? { ...payload.family, state: "approved" }
              : { ...family, state: "approved" };
            const painted = paintFamilyCard(card, approved, { ...ctx, canApprove: false }, cards);
            const message = promoted ? tr("Promoted to Parts Bank.") : tr("Already in Parts Bank.");
            painted.said.textContent = message;
            ctx.setStatus?.(message, "ok");
            const prefix = normalizeBidPrefix(ctx.prefix) || String(ctx.prefix || "").trim();
            await fetchComponentFamiliesForPrefix(prefix, { force: true });
          } else if (response.status === 409 && detail.includes("already_approved")) {
            const painted = paintFamilyCard(card, { ...family, state: "approved" }, { ...ctx, canApprove: false }, cards);
            const message = tr("Already in Parts Bank.");
            painted.said.textContent = message;
            ctx.setStatus?.(message, "ok");
            const prefix = normalizeBidPrefix(ctx.prefix) || String(ctx.prefix || "").trim();
            await fetchComponentFamiliesForPrefix(prefix, { force: true });
          } else if (response.status === 401 || response.status === 403) {
            said.textContent = tr("Promote needs an approver role on this project — sign in again or ask an admin to grant it.");
            retryButton(button);
          } else {
            said.textContent = `${tr("Promote failed")}: ${detail || tr("unknown error")}`;
            retryButton(button);
          }
        } catch (error) {
          if (!isBidMoved(error)) {
            said.textContent = `${tr("Promote failed")}: ${error?.message || String(error || "") || tr("unknown error")}`;
            retryButton(button);
          }
        } finally {
          for (const control of locked) {
            if (control !== button || button.isConnected) control.disabled = false;
          }
        }
      },
    });
    if (button) {
      button.dataset.familyPromote = family.family_id;
      card.appendChild(button);
    }
  }
  return { said, button };
}

export async function paintFamilyCards(host, ctx = {}) {
  if (!host?.ownerDocument) return null;
  const doc = ctx.doc || host.ownerDocument;
  const cards = doc.createElement("div");
  cards.className = "ds-family-cards";
  cards.dataset.familyCards = "1";
  host.appendChild(cards);
  if (typeof ctx.fetcher !== "function") return cards;

  const encPrefix = String(ctx.prefix || "").split("/").map(encodeURIComponent).join("/");
  try {
    const response = await ctx.fetcher(`/v1/bids/${encPrefix}/families`);
    if (!response?.ok) return cards;
    const payload = await response.json();
    if (!Array.isArray(payload?.families) || payload.families.length === 0) return cards;
    for (const family of payload.families) {
      if (!family || typeof family !== "object") continue;
      const card = doc.createElement("div");
      card.className = "vlink-why ds-family-card";
      paintFamilyCard(card, family, ctx, cards);
      cards.appendChild(card);
    }
  } catch (error) {
    if (isBidMoved(error)) return cards;
  }
  return cards;
}
