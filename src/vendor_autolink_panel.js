/**
 * Vendor Links panel (Box D / Decide group).
 *
 * Admin drawer that surfaces the runtime auto-linker's product↔part link
 * PROPOSALS for the active bid and lets an admin accept them. It is the UI for
 * VENDOR_CATALOG_INGEST.md §7.1–§7.2: the matcher is **deterministic and
 * rule-based — it bypasses the LLM entirely** (no model in the propose or write
 * path), so a proposal is a transparent "this SKU's text matches this part's
 * section" claim, never a model guess.
 *
 * Data flow (all through the gateway, bearer-protected, never Spaces directly):
 *
 *   * Propose  — POST /v1/vendor-part-options/auto-link/run { key_prefix, apply:"none" }
 *                returns the ranked proposals (vendor_id, sku, part_type_id,
 *                confidence, reasons). Propose-only: writes nothing.
 *   * Accept   — POST /v1/vendors/{vendor_id}/products/{sku}/link { part_type_id }
 *                the rule-based, audited, reversible write (undo via unlink).
 *   * Accept all exact — POST .../auto-link/run { apply:"exact" } applies the
 *                unambiguous tier in one call.
 *
 * RBAC: the run + link routes require ``admin`` ("admin vendor control"), so the
 * panel renders a read-only hint for non-admins and never fires the fetch. The
 * server is the authority; the client gate is a UX hint only.
 */

import { onSettingsChange } from "./gateway_settings.js";
import { bidScopedFetch, isBidMoved, noteOpenBid } from "./bid_scoped_fetch.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { pathwayButton } from "./pathway_button.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { tr } from "./i18n.js";
import { paintVendorRequirementComparison } from "./vendor_requirement_comparison.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { paintScheduleMarkProposals } from "./pdf_reconstruction_open.js";
import { pegThumb } from "./vendor_peg_thumb.js";
import { explainAction } from "./action_explain.js";
import { paintStepDecLuxonPill } from "./step_dec_luxon_pill.js";
import { paintVacant } from "./ui/vacant.js";
import { paintFault } from "./ui/fault.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

/**
 * Click handler that disables the button while its (async) action runs, so a
 * double-click can't accept the same vendor link (or all-exact batch) twice.
 * @param {HTMLButtonElement} btn
 * @param {() => unknown} run
 */
function _guardedClick(btn, run) {
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await Promise.resolve(run());
    } finally {
      btn.disabled = false;
    }
  });
}

let _vendorLinkBid = () => "";

function _gatewayFetch(path, init = {}) {
  return bidScopedFetch(path, init, _vendorLinkBid);
}

/**
 * Vacant-chrome copy + pathway when auto-link returns zero proposals.
 * Uses metrics the run endpoint already returns (part_count / vendor_count).
 * @param {{ part_count?: number, vendor_count?: number }} metrics
 * @returns {{ message: string, pathways: [string, object][] }}
 */
export function vacantForAutolinkMetrics(metrics = {}, lastAccept = null) {
  const partCount = Number(metrics.part_count || 0);
  const vendorCount = Number(metrics.vendor_count || 0);
  const rfq =
    lastAccept && lastAccept.vendor_id
      ? [
          [
            "Draft RFQ →",
            {
              id: "procurement",
              draftLine: {
                vendor_id: lastAccept.vendor_id,
                ref_kind: "part_type",
                ref_id: lastAccept.part_type_id,
              },
            },
          ],
          ["Open Decision Space →", { id: "decision_space" }],
        ]
      : [];
  if (partCount === 0) {
    return {
      message: tr(
        "No parts with a STEP file for this bid yet. Next: Process and Open in Versions, then come back to link vendors.",
      ),
      pathways: [...rfq, ["Open Versions →", { id: "versions" }]],
    };
  }
  if (vendorCount === 0) {
    return {
      message: tr(
        "The vendor catalogue is empty. Next: open Vendors and add products, then propose links again.",
      ),
      pathways: [...rfq, ["Open Vendors →", { id: "vendor_catalog" }]],
    };
  }
  return {
    message: tr(
      "No links to propose. The catalogue does not match these parts, or every match is already linked. Next: open Vendors and check the products.",
    ),
    pathways: [...rfq, ["Open Vendors →", { id: "vendor_catalog" }]],
  };
}

/**
 * Fetch propose-only proposals for a bid. Returns ``{ proposals, disabled, …counts }``;
 * ``disabled`` is true when the Vendor Catalog feature flag is off (404).
 */
export async function _fetchProposals(prefix, vendorCursor = "") {
  const r = await _gatewayFetch("/v1/vendor-part-options/auto-link/run", {
    method: "POST",
    body: JSON.stringify({ key_prefix: prefix, apply: "none", vendor_cursor: vendorCursor }),
  });
  if (r.status === 404) return { proposals: [], disabled: true, part_count: 0, vendor_count: 0 };
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = await r.json();
  return {
    proposals: Array.isArray(body?.proposals) ? body.proposals : [],
    disabled: false,
    part_count: Number(body?.part_count || 0),
    vendor_count: Number(body?.vendor_count || 0),
    proposed_count: Number(body?.proposed_count || 0),
    unproven: Boolean(body?.unproven),
    next_vendor_cursor: String(body?.next_vendor_cursor || ""),
  };
}

/** Accept one proposal — shared with the OE Decide glance (same audit path). */
export async function _acceptLink(vendorId, sku, partTypeId) {
  const fp = `vendor-link:${vendorId}:${sku}:${partTypeId}`;
  const r = await _gatewayFetch(
    `/v1/vendors/${encodeURIComponent(vendorId)}/products/${encodeURIComponent(sku)}/link`,
    {
      method: "POST",
      body: JSON.stringify({ part_type_id: partTypeId }),
      headers: withIdempotencyKey(
        {},
        keyForRetryableWrite(fp, `vendor-link:${vendorId}:${sku}`),
      ),
    },
  );
  settleRetryableWrite(fp, r.status);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

export async function _applyExact(prefix, vendorCursor = "") {
  const fp = `autolink-exact:${prefix}${vendorCursor ? `:${vendorCursor}` : ""}`;
  const r = await _gatewayFetch("/v1/vendor-part-options/auto-link/run", {
    method: "POST",
    body: JSON.stringify({ key_prefix: prefix, apply: "exact", vendor_cursor: vendorCursor }),
    headers: withIdempotencyKey(
      {},
      keyForRetryableWrite(fp, `autolink-exact:${prefix}`),
    ),
  });
  settleRetryableWrite(fp, r.status);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return r.json();
}

function _confidencePill(confidence) {
  const c = String(confidence || "").trim().toLowerCase();
  if (c === "exact") return { cls: "step-dec-pill step-dec-pill-decided", text: "exact" };
  if (c === "strong") return { cls: "step-dec-pill step-dec-pill-proposed", text: "strong" };
  return { cls: "step-dec-pill", text: c || "weak" };
}

function _shortId(id) {
  const s = String(id || "");
  return s.length > 22 ? `${s.slice(0, 19)}…` : s;
}

function _publishDecision(prefix, payload) {
  try {
    window.eventBus?.publish?.("decision:row_added", {
      source: "vendor_autolink_panel",
      key_prefix: prefix,
      at: Date.now(),
      ...payload,
    });
  } catch {
    /* telemetry publish is best-effort */
  }
}

function renderEmpty(host, message, pathways = [], kind = "vacant", basis) {
  host.innerHTML = "";
  const doc = host.ownerDocument || document;
  const paint = kind === "fault" ? paintFault : paintVacant;
  const node = paint({
    does: message,
    basis: basis || (kind === "fault" ? "unread" : "honest vacant"),
    pathway: pathways.map(([label, payload]) =>
      pathwayButton(label, payload, { document: doc }),
    ),
    document: doc,
  });
  if (node) host.appendChild(node);
}

function renderRows(host, proposals, opts) {
  host.innerHTML = "";
  const exactCount = proposals.filter((p) => p.confidence === "exact").length;
  const parts = new Set(proposals.map((p) => p.part_type_id)).size;

  const summary = el("div", { cls: "step-dec-summary" });
  summary.textContent =
    `${proposals.length} proposals. ${exactCount} exact matches. ${parts} part types. ${tr("Nothing is saved until you Accept.")}`;
  host.appendChild(summary);

  if (!opts.canAdmin) {
    host.appendChild(
      el("div", {
        cls: "step-dec-rbac-hint",
        text: "Read-only view — the admin role is required to propose or accept vendor links.",
      }),
    );
    return;
  }

  if (exactCount > 0) {
    const bar = el("div", { cls: "step-dec-actions", attrs: { style: "margin-bottom:0.5rem" } });
    const allBtn = el("button", {
      cls: "step-dec-btn step-dec-btn-confirm",
      text: `Accept all exact (${exactCount})`,
      attrs: { type: "button" },
    });
    _guardedClick(allBtn, () => opts.onAcceptAllExact());
    bar.appendChild(allBtn);
    host.appendChild(bar);
  }

  const table = el("table", { cls: "step-dec-table" });
  const thead = el("thead");
  const thr = el("tr");
  for (const label of [tr("Peg"), "Part type", "Vendor", "SKU", "Confidence", "Precedent", "Why", "Accept"]) {
    thr.appendChild(el("th", { text: label }));
  }
  thead.appendChild(thr);
  table.appendChild(thead);

  const tbody = el("tbody");
  // Cross-link a cell to the Vendors catalog (was inert text): part type →
  // cross-vendor declared prices; vendor → its master-data record.
  const linkTo = (node, payload) => {
    node.classList.add("vlink-link");
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    const go = () => {
      try {
        window.eventBus?.publish?.("request:open_panel", { id: "vendor_catalog", ...payload });
      } catch {
        /* deep-link is best-effort */
      }
    };
    node.addEventListener("click", go);
    node.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        go();
      }
    });
    return node;
  };
  for (const p of proposals) {
    const row = el("tr");
    row.appendChild(
      el("td", { cls: "vlink-peg-cell" }, [
        pegThumb(p.primary_image_url, { alt: String(p.sku || p.vendor_id || "peg") }),
      ]),
    );
    const ptCode = el("code", { text: _shortId(p.part_type_id), title: p.part_type_id });
    if (p.part_type_id) linkTo(ptCode, { partTypeId: String(p.part_type_id) });
    row.appendChild(el("td", {}, [ptCode]));
    const vCell = el("span", { text: String(p.vendor_id || "") });
    if (p.vendor_id) linkTo(vCell, { vendorId: String(p.vendor_id) });
    row.appendChild(el("td", {}, [vCell]));
    row.appendChild(el("td", {}, [el("code", { text: String(p.sku || "") })]));
    const pill = _confidencePill(p.confidence);
    row.appendChild(el("td", {}, [paintStepDecLuxonPill(pill)]));
    // Precedent corroboration (informational — never changes a tier).
    const precedentBids = Number(p.precedent_bids);
    row.appendChild(
      el("td", {
        cls: "vlink-precedent",
        text:
          Number.isFinite(precedentBids) && precedentBids > 0
            ? `${precedentBids} bid${precedentBids === 1 ? "" : "s"}`
            : "—",
      }),
    );
    const why = el("td", { text: (Array.isArray(p.reasons) ? p.reasons.join("; ") : ""), cls: "vlink-why" });
    paintVendorRequirementComparison(why, p);
    row.appendChild(why);
    const actionsTd = el("td", { cls: "step-dec-actions" });
    const acceptBtn = el("button", {
      cls: "step-dec-btn step-dec-btn-confirm",
      text: "Accept",
      attrs: { type: "button", title: explainAction("vendor_accept") },
    });
    _guardedClick(acceptBtn, () => opts.onAccept(p));
    actionsTd.appendChild(acceptBtn);
    row.appendChild(actionsTd);
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  host.appendChild(table);
}

/**
 * Mount the Vendor Links panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} opts.getActivePrefix
 * @param {(role: string) => boolean} [opts.hasRole]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountVendorAutolinkPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole } = opts;
  if (!panelEl) return { open() {}, refresh: async () => {} };
  _vendorLinkBid = () => resolveActiveBidPrefix(getActivePrefix);
  panelEl.innerHTML = "";

  const header = el("div", { cls: "step-dec-header" });
  header.appendChild(el("h4", { text: "Vendor Links" }));
  panelEl.appendChild(header);

  panelEl.appendChild(
    el("div", {
      cls: "step-dec-subtitle",
      text: tr("These rows propose a vendor product for a part that already exists."),
    }),
  );

  const status = el("div", { cls: "step-dec-status" });
  panelEl.appendChild(status);
  const body = el("div", { cls: "step-dec-body" });
  panelEl.appendChild(body);

  function _setStatus(text, kind = "info", pathways = null) {
    status.textContent = text || "";
    status.dataset.kind = kind;
    if (Array.isArray(pathways)) {
      for (const [label, payload] of pathways) {
        status.appendChild(pathwayButton(label, payload));
      }
    }
  }

  const continuation = el("div", { cls: "step-dec-status" });
  panelEl.appendChild(continuation);
  let vendorCursor = "";
  let cursorPrefix = "";
  let lastAccept = null;
  let keepStatus = "";

  async function refresh() {
    noteOpenBid(_vendorLinkBid);
    const prefix = resolveBidApiPrefix(getActivePrefix);
    if (prefix !== cursorPrefix) {
      vendorCursor = "";
      cursorPrefix = prefix;
    }
    continuation.replaceChildren();
    if (!prefix) {
      renderEmpty(body, tr("No bid is open. Next: open a published bid in Versions."), [
        ["Open Versions →", { id: "versions" }],
      ]);
      _setStatus("");
      return;
    }
    const canAdmin = typeof hasRole === "function" ? Boolean(hasRole("admin")) : true;
    if (!canAdmin) {
      // Propose/accept are admin-gated on the gateway — don't leave operators
      // staring at an empty table with no next move.
      renderEmpty(
        body,
        tr(
          "Admin role is required to propose and accept these links. Next: browse the catalogue, or ask an admin to run Vendor Links.",
        ),
        [
          ["Open Vendors →", { id: "vendor_catalog" }],
          ["Open Help →", { id: "help" }],
          ["Open Versions →", { id: "versions" }],
        ],
        "fault",
        "role",
      );
      _setStatus("");
      return;
    }
    _setStatus(tr("Reading proposed vendor links…"));
    try {
      const { proposals, disabled, part_count, vendor_count, unproven, next_vendor_cursor } = await _fetchProposals(prefix, vendorCursor);
      if (next_vendor_cursor) {
        const next = el("button", { text: tr("Compare next catalogues →"), attrs: { type: "button" } });
        next.addEventListener("click", () => {
          vendorCursor = next_vendor_cursor;
          void refresh();
        });
        continuation.append(next);
      }
      if (disabled) {
        renderEmpty(
          body,
          tr(
            "The vendor catalogue is off on this site. Drawing marks are listed, and no products are proposed. Next: turn the catalogue on in Chat settings.",
          ),
          [["Open Chat settings →", { id: "chat" }]],
          "fault",
          "feature off",
        );
        paintScheduleMarkProposals(body, getOpenManifest());
        _setStatus("");
        return;
      }
      if (!proposals.length) {
        const vacant = unproven ? {
          message: tr("No proposals on this page. Remaining catalogues have not been compared."),
          pathways: [["Open Vendors →", { id: "vendor_catalog" }]],
        } : vacantForAutolinkMetrics({ part_count, vendor_count }, lastAccept);
        renderEmpty(body, vacant.message, vacant.pathways);
        paintScheduleMarkProposals(body, getOpenManifest());
        if (lastAccept) {
          _setStatus(
            keepStatus ||
              "Link accepted. Next: Draft RFQ (Purchase Orders) or Decision Space.",
            "ok",
          );
        } else {
          _setStatus("");
        }
        keepStatus = "";
        return;
      }
      renderRows(body, proposals, {
        canAdmin: true,
        onAccept: async (p) => {
          _setStatus(`Linking ${p.sku} → ${_shortId(p.part_type_id)}…`);
          try {
            await _acceptLink(p.vendor_id, p.sku, p.part_type_id);
            lastAccept = {
              vendor_id: p.vendor_id,
              part_type_id: p.part_type_id,
            };
            _publishDecision(prefix, {
              decisionId: `vlink:${p.vendor_id}:${p.sku}:${p.part_type_id}`,
              kind: "vendor_link",
              vendor_id: p.vendor_id,
              sku: p.sku,
              part_type_id: p.part_type_id,
              confidence: p.confidence,
            });
            keepStatus = "Link accepted.";
            _setStatus("Link accepted.", "ok");
            await refresh();
          } catch (e) {
            _setStatus(
              `${tr("The link was not saved.")} ${e?.message || "not read"}. ${tr("Next: open Vendors or Decision Space.")}`,
              "error",
              [
                ["Open Vendors →", { id: "vendor_catalog" }],
                ["Open Decision Space →", { id: "decision_space" }],
              ],
            );
          }
        },
        onAcceptAllExact: async () => {
          _setStatus("Accepting all exact links…");
          try {
            // Keep the RFQ handoff alive after bulk accept (field UAT: Accept
            // all left the empty state without Draft RFQ).
            const firstExact = proposals.find((p) => p.confidence === "exact");
            const res = await _applyExact(prefix, vendorCursor);
            if (firstExact) {
              lastAccept = {
                vendor_id: firstExact.vendor_id,
                part_type_id: firstExact.part_type_id,
              };
            }
            _publishDecision(prefix, {
              decisionId: `vlink:exact:${Date.now()}`,
              kind: "vendor_link_bulk",
              applied: Number(res?.applied_count || 0),
            });
            const n = Number(res?.applied_count || 0);
            keepStatus = `Accepted ${n} exact link(s).`;
            _setStatus(keepStatus, "ok");
            await refresh();
          } catch (e) {
            _setStatus(
              `${tr("The links were not saved.")} ${e?.message || "not read"}. ${tr("Next: open Vendors or Decision Space.")}`,
              "error",
              [
                ["Open Vendors →", { id: "vendor_catalog" }],
                ["Open Decision Space →", { id: "decision_space" }],
              ],
            );
          }
        },
      });
      paintScheduleMarkProposals(body, getOpenManifest());
      _setStatus(keepStatus || "", keepStatus ? "ok" : "info");
      keepStatus = "";
    } catch (e) {
      if (isBidMoved(e)) return;
      renderEmpty(
        body,
        `${tr("The links did not load.")} ${e?.message || "not read"}. ${tr("Next: open Chat settings or Vendors.")}`,
        [
          ["Open Chat settings →", { id: "chat" }],
          ["Open Vendors →", { id: "vendor_catalog" }],
        ],
        "fault",
        "unread",
      );
      _setStatus("");
    }
  }

  let didLoad = false;
  toggleBtn?.addEventListener("click", async () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      didLoad = true;
      await refresh();
    }
  });

  onSettingsChange(() => {
    if (didLoad && panelEl.classList.contains("visible")) {
      void refresh();
    }
  });

  // S12 c4 — refetch when the active bid switches while the panel is open.
  subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added"],
  });

  return {
    open() {
      panelEl.classList.add("visible");
      didLoad = true;
      void refresh();
    },
    refresh,
  };
}
