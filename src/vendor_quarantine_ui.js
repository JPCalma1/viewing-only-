/**
 * Public quarantine strip (ARRIVALS_TRAY.md) — the operator gate on public
 * vendor file drops.
 *
 * GET  /v1/vendor-drop/quarantine                    (bearer + viewer)
 * POST /v1/vendor-drop/quarantine/{id}/decision      (accept | dismiss)
 *
 * Public files land quarantined, never in a bid. Accept moves a file to the
 * operator-visible accepted tray — entering a bid stays a separate human
 * pull through the normal doors. No new drawer; lives on Vendor Catalog.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { truthChip } from "./truth_chip.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { reloadPastStaleCache } from "./build_stamp.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";
import {
  catalogDraftYieldLine,
  catalogTicketYieldLine,
  noteCatalogDrop,
  suggestCatalogVendorId,
} from "./vendor_drop_catalog_face.js";

export const QUARANTINE_LIST_PATH = "/v1/vendor-drop/quarantine";
export const MESSAGES_LIST_PATH = "/v1/vendor-drop/messages";
export const CATALOG_DRAFT_PATH = (id) =>
  `/v1/vendor-drop/quarantine/${encodeURIComponent(id)}/catalog-draft`;
export const CATALOG_COMMIT_PATH = (id) =>
  `/v1/vendor-drop/quarantine/${encodeURIComponent(id)}/catalog-commit`;
export const GPU_TICKET_PATH = (id) =>
  `/v1/vendor-drop/quarantine/${encodeURIComponent(id)}/gpu-ticket`;

const CATALOG_EXT = /\.(csv|xlsx|xls|pdf|png|jpe?g|webp)$/i;

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

async function _defaultFetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  try {
    return await fetchWithDeadline(url, {
      mode: "cors",
      cache: "no-store",
      ...init,
      headers: {
        Authorization: auth.authorization,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
    });
  } catch (e) {
    const named = fetchFailureText("gateway", e);
    if (named === String(e?.message || e)) throw e;
    const err = new Error(named);
    err.name = e && e.name ? e.name : "Error";
    throw err;
  }
}

/** Mail-flow: what a mailed file is, read by the gateway from its subject or file name. */
function mailKindSay(kind) {
  if (kind === "purchase_order") return tr("Purchase order");
  if (kind === "rfq") return tr("Request for quotation");
  if (kind === "quotation") return tr("Quotation");
  if (kind === "bid") return tr("Bid");
  if (kind === "price_list") return tr("Price list");
  if (kind === "datasheet") return tr("Datasheet");
  return "";
}

/** One readable line per quarantined entry. A catalog-mail file names its message (VENDOR_MAIL_IN M6),
 * which way it went (MDCC's own PO or RFQ under mail-flow rule B) and what it reads as. */
export function quarantineEntryLine(entry = {}) {
  const kb = Math.max(1, Math.round(Number(entry.size || 0) / 1024));
  const mail = entry.source === "catalog-mail" && entry.mail && typeof entry.mail === "object" ? entry.mail : null;
  if (mail) {
    const who = mail.sender_name ? `${mail.sender_name} <${mail.sender || "?"}>` : mail.sender || "?";
    const day = String(mail.received_at || "").slice(0, 10);
    const via = String(mail.came_from || "").startsWith("link:") ? ` · ${tr("from a link")}` : "";
    const sent = mail.direction === "sent";
    const kind = mailKindSay(mail.kind);
    const to = sent && mail.counterpart ? ` → ${mail.counterpart}` : "";
    return `${entry.filename || "file"} · ${kb} KB · ${sent ? tr("Sent by MDCC") : tr("From mail")}${kind ? ` · ${kind}` : ""}: ${who}${to}${mail.subject ? ` · “${mail.subject}”` : ""}${day ? ` · ${day}` : ""}${via}`;
  }
  return `${entry.filename || "file"} · ${kb} KB · ${entry.company || "?"} (${entry.work_email || "?"})${entry.note ? ` — ${entry.note}` : ""}`;
}

/** Whether the catalog mailbox is read on this gateway, and when it was last read. "" without a reading. */
export function catalogMailLine(mail) {
  if (!mail || typeof mail !== "object") return "";
  if (!mail.configured) return tr("Catalog mail is not read here yet: the catalog mailbox is not set up.");
  if (mail.failing_since) {
    return tr("Catalog mail is failing: the last read failed at {at} ({why}). Ask an admin to check the mailbox secret and access policy.")
      .replace("{at}", String(mail.failing_since).replace("T", " ").slice(0, 16))
      .replace("{why}", String(mail.failure || "unknown").slice(0, 80));
  }
  const at = String(mail.last_read_at || "");
  return at ? tr("Catalog mail: last read {at}.").replace("{at}", at.replace("T", " ").slice(0, 16))
    : tr("Catalog mail: set up, not read yet.");
}

/**
 * @param {{ host: HTMLElement, hasRole?: (role: string) => boolean, gatewayFetch?: Function, onCommitted?: (pack: { vendorId: string, skuCount: number }) => void }} opts
 */
export function mountVendorQuarantineStrip(opts) {
  const host = opts?.host;
  if (!host) return { refresh() {} };
  const fetchFn = opts.gatewayFetch || _defaultFetch;
  const canDecide = typeof opts.hasRole === "function" ? Boolean(opts.hasRole("operator")) : false;

  async function refresh() {
    host.innerHTML = "";
    const box = el("div", {
      cls: "vcat-quarantine",
      attrs: { "data-vendor-quarantine": "1" },
      style: "margin:8px 0 12px;padding:8px 10px;border:1px solid #4a3f2f;border-radius:6px;",
    });
    box.appendChild(el("div", { text: tr("Vendor files — quarantine"), style: "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem)" }));
    host.appendChild(box);

    let body = null;
    try {
      const r = await fetchFn(QUARANTINE_LIST_PATH);
      if (r.status === 404) {
        // Flag-off honesty: the lane simply is not mounted here.
        box.appendChild(el("div", { text: tr("Quarantine lane is not enabled on this gateway."), style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75" }));
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      body = await r.json();
    } catch (e) {
      box.appendChild(el("div", {
        text: `${tr("Could not read the quarantine:")} ${String((e && e.message) || e)}`,
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8",
      }));
      // The block names its fix and carries the door to it.
      const retry = el("button", { text: tr("Retry"), attrs: { type: "button" } });
      retry.addEventListener("click", () => void refresh());
      box.appendChild(retry);
      return;
    }

    const mailLine = catalogMailLine(body?.mail);
    if (mailLine) {
      box.appendChild(el("div", { text: mailLine, attrs: { "data-catalog-mail": body.mail.configured ? "on" : "off" },
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75" }));
    }
    const entries = Array.isArray(body?.entries) ? body.entries : [];
    const pending = entries.filter((x) => x && x.status === "pending_review");
    // V10: an Accepted mail quote attaches to the RFQ it names (operator; never automatic).
    // W11: a deploy renames the chunk; an open tab says so and offers Reload instead of failing silently.
    if (canDecide) {
      void import("./mail_quote_attach_ui.js").then((m) => m.paintMailQuoteAttach(box, entries, fetchFn)).catch(() => {
        const line = el("div", { text: tr("Mail-quote attach did not load — the app was updated. Reload the page."),
          style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8" });
        const reload = el("button", { text: tr("Reload page"), attrs: { type: "button", "data-mail-quote-reload": "1" } });
        reload.addEventListener("click", () => reloadPastStaleCache());
        line.appendChild(reload);
        box.appendChild(line);
      });
    }
    if (!pending.length) {
      box.appendChild(el("div", {
        text: tr("No vendor files waiting — quarantine is clear."),
        attrs: { "data-quarantine-empty": "1" },
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75",
      }));
      return;
    }
    box.appendChild(el("div", {
      text: tr("Files below came from outside MDCC (a public drop or catalog mail). Accept moves a file to the accepted tray — never into a bid."),
      style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.7;margin:2px 0 6px",
    }));
    for (const entry of pending) {
      const row = el("div", {
        attrs: { "data-quarantine-entry": String(entry.entry_id || "") },
        style: "display:flex;align-items:center;gap:8px;margin:3px 0;font-size:var(--lux-fs-xs, 0.8rem)",
      });
      const lineWrap = el("span", { style: "flex:1" });
      lineWrap.appendChild(el("span", { text: quarantineEntryLine(entry) }));
      row.appendChild(lineWrap);
      const mail = entry.mail || {};
      const price = entry.source === "catalog-mail" && ["quotation", "price_list", "bid", "purchase_order"].includes(mail.kind);
      const who = price ? (mail.sender_name || mail.sender || entry.company || entry.name || "mail") : (entry.company || entry.name || "drop");
      const subject = `vendor-drop · ${who} · ${entry.filename || entry.entry_id || "file"} · ${price ? "price" : "claim"}`;
      row.appendChild(truthChip({ prefix: "vendor-drop", path: `/v1/vendor-drop/truth?subject=${encodeURIComponent(subject)}` }));
      const eid = String(entry.entry_id || "");
      const canCatalog = CATALOG_EXT.test(String(entry.filename || ""));
      let ticketQueued = false;
      if (canCatalog && eid) {
        try {
          const dr = await fetchFn(CATALOG_DRAFT_PATH(eid));
          if (dr.ok) {
            const pack = await dr.json();
            ticketQueued = String(pack?.ticket?.status || "").toLowerCase() === "queued";
            const yieldLine = catalogDraftYieldLine(pack?.draft);
            const ticketLine = catalogTicketYieldLine(pack?.ticket, pack?.draft);
            if (yieldLine) {
              lineWrap.appendChild(
                el("div", {
                  text: yieldLine,
                  attrs: { "data-catalog-draft-yield": "1" },
                  style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8;margin-top:2px",
                }),
              );
            }
            if (ticketLine) {
              lineWrap.appendChild(
                el("div", {
                  text: ticketLine,
                  attrs: { "data-gpu-ticket-yield": "1" },
                  style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8;margin-top:2px",
                }),
              );
            }
            noteCatalogDrop({
              status: pack?.status,
              skuCount: Number(pack?.draft?.sku_count) || 0,
              unreadCount: Number(pack?.draft?.unread_count) || 0,
              engine: pack?.draft?.engine,
            });
          }
        } catch {
          /* draft 404 = catalog flag off — strip stays the tray door */
        }
      }
      if (canDecide) {
        for (const action of ["accept", "dismiss"]) {
          const btn = el("button", {
            text: action === "accept" ? tr("Accept into tray") : tr("Dismiss"),
            cls: "step-dec-btn",
            attrs: { type: "button", "data-quarantine-action": action },
          });
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            try {
              const r = await fetchFn(
                `${QUARANTINE_LIST_PATH}/${encodeURIComponent(String(entry.entry_id || ""))}/decision`,
                { method: "POST", body: JSON.stringify({ action }) },
              );
              if (!r.ok) {
                const detail = await r.text().catch(() => "");
                row.appendChild(el("span", { text: `${tr("Failed:")} ${detail.slice(0, 120)}`, style: "opacity:.8" }));
                btn.disabled = false;
                return;
              }
              await refresh();
            } catch (e) {
              row.appendChild(el("span", { text: `${tr("Failed:")} ${String((e && e.message) || e)}`, style: "opacity:.8" }));
              btn.disabled = false;
            }
          });
          row.appendChild(btn);
        }
        if (canCatalog && eid) {
          if (!ticketQueued) {
            const ticketBtn = el("button", {
              text: tr("Record ₱100 / $2 ticket"),
              cls: "step-dec-btn",
              attrs: { type: "button", "data-gpu-ticket": "1" },
            });
            ticketBtn.addEventListener("click", async () => {
              ticketBtn.disabled = true;
              try {
                const r = await fetchFn(GPU_TICKET_PATH(eid), {
                  method: "POST",
                  body: JSON.stringify({ amount: 100, currency: "PHP" }),
                });
                if (!r.ok) {
                  const detail = await r.text().catch(() => "");
                  row.appendChild(el("span", { text: `${tr("Failed:")} ${detail.slice(0, 120)}`, style: "opacity:.8" }));
                  ticketBtn.disabled = false;
                  return;
                }
                await refresh();
              } catch (e) {
                row.appendChild(el("span", { text: `${tr("Failed:")} ${String((e && e.message) || e)}`, style: "opacity:.8" }));
                ticketBtn.disabled = false;
              }
            });
            row.appendChild(ticketBtn);
          }
          const vendorIn = el("input", {
            attrs: {
              type: "text",
              "data-catalog-vendor-id": "1",
              placeholder: tr("Vendor ID"),
              maxlength: "63",
            },
            style: "width:9rem;font-size:var(--lux-fs-xs, 0.8rem)",
          });
          const suggested = suggestCatalogVendorId(entry.company);
          if (suggested) vendorIn.value = suggested;
          const commit = el("button", {
            text: tr("Save to catalog →"),
            cls: "step-dec-btn",
            attrs: { type: "button", "data-catalog-commit": "1" },
          });
          commit.addEventListener("click", async () => {
            const vendorId = String(vendorIn.value || "").trim();
            if (!vendorId) {
              row.appendChild(el("span", { text: tr("Enter a vendor ID to save."), style: "opacity:.8" }));
              return;
            }
            commit.disabled = true;
            try {
              const r = await fetchFn(CATALOG_COMMIT_PATH(eid), {
                method: "POST",
                body: JSON.stringify({ vendor_id: vendorId, create_missing: true }),
              });
              if (!r.ok) {
                const detail = await r.text().catch(() => "");
                row.appendChild(el("span", { text: `${tr("Failed:")} ${detail.slice(0, 120)}`, style: "opacity:.8" }));
                commit.disabled = false;
                return;
              }
              const body = await r.json().catch(() => ({}));
              const skuCount = Number(body?.sku_count) || 0;
              noteCatalogDrop({
                status: "catalog_committed",
                vendorId,
                skuCount,
              });
              if (typeof opts.onCommitted === "function") {
                try {
                  opts.onCommitted({ vendorId, skuCount });
                } catch {
                  /* parent refresh is best-effort — strip still clears */
                }
              }
              await refresh();
            } catch (e) {
              row.appendChild(el("span", { text: `${tr("Failed:")} ${String((e && e.message) || e)}`, style: "opacity:.8" }));
              commit.disabled = false;
            }
          });
          row.appendChild(vendorIn);
          row.appendChild(commit);
        }
      } else {
        const wait = el("span", { style: "opacity:.6;display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap" });
        wait.appendChild(document.createTextNode(tr("Operator role decides.")));
        wait.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        row.appendChild(wait);
      }
      box.appendChild(row);
    }
  }

  void refresh();
  return { refresh };
}

/** One readable line per message drop (no file — company + link + note). */
export function messageEntryLine(entry = {}) {
  return `${entry.company || "?"} (${entry.work_email || "?"})${entry.share_url ? ` — ${entry.share_url}` : ""}${entry.note ? ` — ${entry.note}` : ""}`;
}

/**
 * Message drops strip — the sweep (2026-09-01) found the MAIN #vendor-drop
 * form (company + email + share link) had no employee surface at all; drops
 * rotted pending a mailto nobody sends. Operators Accept (reviewed — pull via
 * normal doors) or Dismiss; never an auto-catalog / bid pull.
 *
 * POST /v1/vendor-drop/messages/{id}/decision  (accept | dismiss)
 *
 * @param {{ host: HTMLElement, hasRole?: (role: string) => boolean, gatewayFetch?: Function }} opts
 */
export function mountVendorMessageDropsStrip(opts) {
  const host = opts?.host;
  if (!host) return { refresh() {} };
  const fetchFn = opts.gatewayFetch || _defaultFetch;
  const canDecide = typeof opts.hasRole === "function" ? Boolean(opts.hasRole("operator")) : false;

  async function refresh() {
    host.innerHTML = "";
    const box = el("div", {
      cls: "vcat-quarantine",
      attrs: { "data-vendor-messages": "1" },
      style: "margin:8px 0 12px;padding:8px 10px;border:1px solid #2f3f4a;border-radius:6px;",
    });
    box.appendChild(el("div", { text: tr("Vendor drop-ins — pending notes"), style: "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem)" }));
    host.appendChild(box);

    let body = null;
    try {
      const r = await fetchFn(MESSAGES_LIST_PATH);
      if (r.status === 404) {
        box.appendChild(el("div", { text: tr("Vendor drop lane is not enabled on this gateway."), style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75" }));
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      body = await r.json();
    } catch (e) {
      box.appendChild(el("div", {
        text: `${tr("Could not read the drop-ins:")} ${String((e && e.message) || e)}`,
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8",
      }));
      const retry = el("button", { text: tr("Retry"), attrs: { type: "button" } });
      retry.addEventListener("click", () => void refresh());
      box.appendChild(retry);
      return;
    }

    const entries = Array.isArray(body?.entries) ? body.entries : [];
    const pending = entries.filter((x) => x && x.status === "pending_review");
    if (!pending.length) {
      box.appendChild(el("div", {
        text: tr("No vendor notes waiting."),
        attrs: { "data-messages-empty": "1" },
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75",
      }));
      return;
    }
    box.appendChild(el("div", {
      text: tr("Each note is a vendor asking to join. Accept says you'll open their link and pull their files; Dismiss clears it. Nothing goes live silently."),
      style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.7;margin:2px 0 6px",
    }));
    for (const entry of pending) {
      const row = el("div", {
        attrs: { "data-message-entry": String(entry.entry_id || "1") },
        style: "display:flex;align-items:center;gap:8px;margin:3px 0;font-size:var(--lux-fs-xs, 0.8rem)",
      });
      row.appendChild(el("span", { text: messageEntryLine(entry), style: "flex:1" }));
      if (canDecide && entry.entry_id) {
        for (const action of ["accept", "dismiss"]) {
          const btn = el("button", {
            text: action === "accept" ? tr("Accept — I'll pull") : tr("Dismiss"),
            cls: "step-dec-btn",
            attrs: { type: "button", "data-message-action": action },
          });
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            try {
              const r = await fetchFn(
                `${MESSAGES_LIST_PATH}/${encodeURIComponent(String(entry.entry_id))}/decision`,
                { method: "POST", body: JSON.stringify({ action }) },
              );
              if (!r.ok) {
                const detail = await r.text().catch(() => "");
                row.appendChild(el("span", { text: `${tr("Failed:")} ${detail.slice(0, 120)}`, style: "opacity:.8" }));
                btn.disabled = false;
                return;
              }
              await refresh();
            } catch (e) {
              row.appendChild(el("span", { text: `${tr("Failed:")} ${String((e && e.message) || e)}`, style: "opacity:.8" }));
              btn.disabled = false;
            }
          });
          row.appendChild(btn);
        }
      } else if (!canDecide) {
        const wait = el("span", { style: "opacity:.6;display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap" });
        wait.appendChild(document.createTextNode(tr("Operator role decides.")));
        wait.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
        row.appendChild(wait);
      }
      box.appendChild(row);
    }
  }

  void refresh();
  return { refresh };
}

export default {
  mountVendorQuarantineStrip,
  mountVendorMessageDropsStrip,
  quarantineEntryLine,
  messageEntryLine,
  QUARANTINE_LIST_PATH,
  MESSAGES_LIST_PATH,
  CATALOG_DRAFT_PATH,
  CATALOG_COMMIT_PATH,
  GPU_TICKET_PATH,
};
