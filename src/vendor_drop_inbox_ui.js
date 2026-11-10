/**
 * Invitation replies — this firm only. Not a catalog strip.
 *
 * GET  /v1/vendor-drop/inbox
 * POST /v1/vendor-drop/invitations
 * POST /v1/vendor-drop/inbox/{id}/decision
 *
 * Lives on Vendor Catalog. Accept stays in the inviting workspace.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";

export const INBOX_LIST_PATH = "/v1/vendor-drop/inbox";
export const INVITE_ISSUE_PATH = "/v1/vendor-drop/invitations";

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

export function inboxEntryLine(entry = {}) {
  const name = entry.filename || entry.note || "note";
  return `${name} · ${entry.company || "?"} — ${tr("this firm only, not the catalog")}`;
}

/**
 * @param {{ afterEl: HTMLElement, hasRole?: (role: string) => boolean, getActivePrefix?: () => string, gatewayFetch?: Function }} opts
 */
export function mountVendorDropInboxStrip(opts) {
  const afterEl = opts?.afterEl;
  if (!afterEl?.parentNode) return { refresh() {} };
  const fetchFn = opts.gatewayFetch || _defaultFetch;
  const canIssue = typeof opts.hasRole === "function" ? Boolean(opts.hasRole("operator")) : false;
  const host = el("div");
  afterEl.parentNode.insertBefore(host, afterEl.nextSibling);

  async function refresh() {
    host.innerHTML = "";
    const box = el("div", {
      cls: "vcat-inbox",
      attrs: { "data-vendor-inbox": "1" },
      style: "margin:8px 0 12px;padding:8px 10px;border:1px solid #3f4a3f;border-radius:6px;",
    });
    box.appendChild(
      el("div", {
        text: tr("Invitation replies — this firm only"),
        style: "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem)",
      }),
    );
    box.appendChild(
      el("div", {
        text: tr("Catalog commit is not on this strip. Accept stays with this firm."),
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8;margin:0.2rem 0 0.5rem",
      }),
    );
    host.appendChild(box);

    if (canIssue) {
      const issue = el("button", {
        text: tr("Issue a private vendor reply link"),
        attrs: { type: "button", "data-issue-invite": "1" },
        style: "font:inherit;font-size:var(--lux-fs-xs, 0.8rem);margin:0 0 0.5rem",
      });
      issue.addEventListener("click", async () => {
        issue.disabled = true;
        try {
          const prefix =
            typeof opts.getActivePrefix === "function"
              ? String(opts.getActivePrefix() || "").trim()
              : "";
          const r = await fetchFn(INVITE_ISSUE_PATH, {
            method: "POST",
            body: JSON.stringify(prefix ? { key_prefix: prefix } : {}),
          });
          const data = await r.json().catch(() => ({}));
          const detailText =
            typeof data.detail === "string"
              ? data.detail
              : data.detail && typeof data.detail === "object"
                ? String(data.detail.reason || data.detail.message || data.detail.fix || "").trim()
                : "";
          if (!r.ok) throw new Error(detailText || `HTTP ${r.status}`);
          const path = String(data.path || "");
          const line = el("div", {
            text: `${tr("Private reply link (this firm reviews — not the catalog)")} ${path}`,
            style: "font-size:var(--lux-fs-xs, 0.8rem)",
            attrs: { "data-issued-invite-path": path },
          });
          box.appendChild(line);
        } catch (e) {
          box.appendChild(
            el("div", {
              text: `${tr("Could not issue the link:")} ${String((e && e.message) || e)}`,
              style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8",
            }),
          );
        } finally {
          issue.disabled = false;
        }
      });
      box.appendChild(issue);
    } else {
      const who = el("div", {
        text: tr("Operator role issues the link."),
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8;margin:0 0 0.5rem",
      });
      who.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }));
      box.appendChild(who);
    }

    let body = null;
    try {
      const r = await fetchFn(INBOX_LIST_PATH);
      if (r.status === 404) {
        box.appendChild(
          el("div", {
            text: tr("Invitation inbox is not enabled on this gateway."),
            style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75",
          }),
        );
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      body = await r.json();
    } catch (e) {
      box.appendChild(
        el("div", {
          text: `${tr("Could not read invitation replies:")} ${String((e && e.message) || e)}`,
          style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.8",
        }),
      );
      return;
    }

    const entries = Array.isArray(body?.entries) ? body.entries : [];
    const pending = entries.filter((x) => x && x.status === "pending_review");
    if (!pending.length) {
      box.appendChild(
        el("div", {
          text: tr("No invitation replies waiting."),
          style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75",
        }),
      );
      return;
    }
    for (const entry of pending) {
      const row = el("div", {
        style: "display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;margin-top:0.35rem;font-size:var(--lux-fs-xs, 0.8rem)",
      });
      row.appendChild(el("span", { text: inboxEntryLine(entry) }));
      if (canIssue) {
        const accept = el("button", {
          text: tr("Accept stays in this firm — never the catalog"),
          attrs: {
            type: "button",
            "data-inbox-action": "accept",
            "data-entry-id": String(entry.entry_id || ""),
          },
        });
        accept.addEventListener("click", async () => {
          accept.disabled = true;
          try {
            const r = await fetchFn(
              `/v1/vendor-drop/inbox/${encodeURIComponent(entry.entry_id)}/decision`,
              { method: "POST", body: JSON.stringify({ action: "accept" }) },
            );
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            await refresh();
          } catch (e) {
            accept.disabled = false;
            accept.title = String((e && e.message) || e);
          }
        });
        row.appendChild(accept);
      }
      box.appendChild(row);
    }
  }

  void refresh();
  return { refresh };
}
