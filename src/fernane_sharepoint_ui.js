/**
 * Retired Fernane Graph door — vendor pull is the bid Catalog label.
 *
 * GET  /v1/vendors/fernane/sharepoint/status   (never 404s; retired reading)
 * GET  /v1/vendors/fernane/sharepoint/files    (410 — do not call)
 * POST /v1/vendors/fernane/sharepoint/ingest   (410 — do not call)
 * POST /v1/bids/{prefix}/sharepoint/pull       {label: "Catalog"}
 *
 * No new drawer. Server stays the authority. No dead end: Bind / Pull Catalog.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";
import { pathwayButton } from "./pathway_button.js";
import { announceCatalogPulled } from "./sharepoint_catalog_after_pull.js";
import { tr } from "./i18n.js";
import { paintVacant } from "./ui/vacant.js";
import { paintFault } from "./ui/fault.js";

export const FERNANE_STATUS_PATH = "/v1/vendors/fernane/sharepoint/status";
export const FERNANE_FILES_PATH = "/v1/vendors/fernane/sharepoint/files";
export const FERNANE_INGEST_PATH = "/v1/vendors/fernane/sharepoint/ingest";

export function bidCatalogPullPath(prefix) {
  const clean = String(prefix || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  return `/v1/bids/${encodeURIComponent(clean).replace(/%2F/g, "/")}/sharepoint/pull`;
}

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

export async function defaultFernaneGatewayFetch(path, init = {}) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) throw new Error("Gateway not configured.");
  const url = auth.gatewayUrl.replace(/\/+$/, "") + path;
  return fetchWithDeadline(url, {
    mode: "cors",
    cache: "no-store",
    ...init,
    headers: {
      Authorization: auth.authorization,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

export function summarizeCatalogPull(body = {}) {
  const n = Number(body.transferred || 0);
  return tr("{n} Catalog file(s) pulled on the bid.").replace("{n}", String(n));
}

export function fernaneStatusCopy(status = {}) {
  const reason = String(status.reason || "").trim();
  if (reason) return reason;
  return tr("Third door deleted — pull Catalog on the bid binding.");
}

export function fernaneRetiredDetail() {
  return tr(
    "Fernane Graph is retired. Vendor files pull through POST /v1/bids/{prefix}/sharepoint/pull with label Catalog.",
  );
}

function appendFace(box, does, opts = {}) {
  const doc = box.ownerDocument || document;
  const kind = opts.kind === "fault" ? "fault" : "vacant";
  const paint = kind === "fault" ? paintFault : paintVacant;
  const node = paint({
    does,
    basis: opts.basis || (kind === "fault" ? "unread" : "honest vacant"),
    pathway: opts.pathway,
    document: doc,
  });
  if (node) box.appendChild(node);
  return node;
}

function appendCatalogPathways(box, { needBid } = {}) {
  if (needBid) {
    box.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }, { next: true }));
  }
  box.appendChild(
    pathwayButton(tr("Open Live Bid Package →"), { id: "bid_upload" }, { primary: !needBid }),
  );
  box.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }, { quiet: true }));
}

/**
 * @param {{ host: HTMLElement, getActivePrefix?: () => string, onPulled?: () => void, gatewayFetch?: Function }} opts
 */
export function mountFernaneSharepointStrip(opts) {
  const host = opts?.host;
  if (!host) return { refresh() {} };
  const fetchFn = opts.gatewayFetch || defaultFernaneGatewayFetch;

  function prefixOf() {
    if (typeof opts.getActivePrefix === "function") {
      return String(opts.getActivePrefix() || "").trim();
    }
    return "";
  }

  async function refresh() {
    host.innerHTML = "";
    const box = el("div", {
      cls: "vcat-fernane",
      attrs: { "data-fernane-sharepoint": "1" },
      style: "margin:8px 0 12px;padding:8px 10px;border:1px solid #3a4558;border-radius:6px;",
    });
    box.appendChild(el("div", { cls: "vcat-fernane-title", text: tr("Fernane SharePoint") }));
    host.appendChild(box);

    let status;
    try {
      const r = await fetchFn(FERNANE_STATUS_PATH);
      status = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 200) status = { usable: false, retired: true, reason: "" };
    } catch {
      appendFace(box, tr("Could not load Fernane SharePoint status."), {
        kind: "fault",
        basis: "unread",
        pathway: pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
      });
      return;
    }

    box.appendChild(el("div", { cls: "step-dec-subtitle", text: fernaneStatusCopy(status) }));
    appendFace(box, fernaneRetiredDetail());

    const prefix = prefixOf();
    if (!prefix) {
      appendFace(box, tr("Open a bid, bind the library, then Pull Catalog."));
      appendCatalogPathways(box, { needBid: true });
      return;
    }

    appendFace(box, tr("Bind the library on this bid, then Pull Catalog."));
    const btn = el("button", {
      cls: "pathway-btn",
      text: tr("Pull catalog"),
      attrs: { type: "button", "data-catalog-pull": "1" },
    });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = tr("Pulling catalog…");
      try {
        const graphHeaders =
          opts.graphHeaders ||
          (await import("./sharepoint_graph_assertion.js")).graphAssertionHeaders;
        const assertion = await graphHeaders(opts);
        const fp = `catalog-pull:${prefix}`;
        const key = keyForRetryableWrite(fp, `sharepoint-catalog-pull:${prefix}`);
        const r = await fetchFn(bidCatalogPullPath(prefix), {
          method: "POST",
          body: JSON.stringify({ label: "Catalog" }),
          headers: withIdempotencyKey(assertion, key),
        });
        settleRetryableWrite(fp, r.status);
        const body = await r.json().catch(() => ({}));
        if (!r.ok) {
          const detail = typeof body.detail === "string" ? body.detail : tr("Catalog pull failed");
          appendFace(box, detail, { kind: "fault", basis: "unread" });
          return;
        }
        const result = el("div", { cls: "vcat-fernane-result" });
        box.appendChild(result);
        result.textContent = announceCatalogPulled(body, prefix, { resultEl: result });
        if (typeof opts.onPulled === "function") opts.onPulled();
      } catch (e) {
        appendFace(box, e?.message || tr("Catalog pull failed"), {
          kind: "fault",
          basis: "unread",
        });
      } finally {
        btn.disabled = false;
        btn.textContent = tr("Pull catalog");
      }
    });
    box.appendChild(btn);
    appendCatalogPathways(box);
  }

  const ready = refresh();
  return { refresh, ready };
}
