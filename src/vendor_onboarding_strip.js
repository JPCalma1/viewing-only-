/**
 * Vendor Onboarding & Catalog Readiness strip (Phase 21 V2).
 *
 * Renders the 3-step readiness bar from
 * `GET /v1/vendors/{vendor_id}/onboarding-readiness`:
 *
 *   ① Profile & Trades Registered
 *   ② Spec & Envelope Fields Complete per catalog SKU
 *      (fire_rating · stc · section_profile · dimensions)
 *   ③ Matched to K project Component Families
 *
 * Mounted inside the vendor detail expand on the Vendor Catalog panel — the
 * same record operators curate. Honest states throughout: gateway
 * unconfigured, 401/403 role hint, feature-flag 404, fetch error, and a
 * `needs_bid` state when no project is active (families live per-bid). Every
 * blocker names its fix and carries a button to it.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";

export const READINESS_PATH = (vendorId, keyPrefix) =>
  `/v1/vendors/${encodeURIComponent(vendorId)}/onboarding-readiness` +
  (keyPrefix ? `?key_prefix=${encodeURIComponent(keyPrefix)}` : "");

const STEP_COPY = {
  profile_trades: {
    title: () => tr("Profile & Trades Registered"),
    fix: () => tr("Declare processes or materials on the vendor profile."),
    pathway: [() => tr("Register / update vendor →"), { id: "vendor_self_register" }],
  },
  spec_envelope: {
    title: () => tr("Spec & Envelope Fields Complete"),
    fix: () => tr("Add the named spec columns and re-ingest the catalog CSV."),
    pathway: [() => tr("Upload catalog →"), { id: "vendor_self_register" }],
  },
  family_match: {
    title: () => tr("Matched to Project Component Families"),
    fix: () => tr("Open a bid so families can be read, then link SKUs in Vendor Links."),
    pathway: [() => tr("Open Vendor Links →"), { id: "vendor_links" }],
  },
};

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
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
  if (!auth.configured) {
    const err = new Error("Gateway not configured.");
    err.code = "gateway_unconfigured";
    throw err;
  }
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

function _stepStateText(step) {
  if (step.state === "done") return tr("done");
  if (step.state === "needs_bid") return tr("needs an open bid");
  return tr("to do");
}

function _stepDetail(step) {
  if (step.id === "profile_trades") {
    if (step.state === "done") return tr("Profile and trades are on record.");
    return `${tr("Missing:")} ${(step.missing || []).join(", ")}.`;
  }
  if (step.id === "spec_envelope") {
    if (!step.skus_total) {
      return tr("No catalog SKUs yet — ingest a price/spec list first.");
    }
    if (step.state === "done") {
      return `${step.skus_complete}/${step.skus_total} ${tr("SKUs complete")}.`;
    }
    const named = (step.missing || [])
      .map((m) => `${m.sku} (${(m.fields || []).join(", ")})`)
      .join(" · ");
    return `${step.skus_complete}/${step.skus_total} ${tr("SKUs complete")} — ${tr("missing")}: ${named}.`;
  }
  // family_match
  if (step.state === "needs_bid") {
    return tr("Component Families live per bid — open one to count matches.");
  }
  return `${tr("Matched")} ${step.matched_skus} ${tr("SKU(s) to")} ${step.matched_families} ${tr("familie(s)")}.`;
}

/**
 * @param {{ host: HTMLElement, vendorId: string, getActivePrefix?: () => string, gatewayFetch?: Function }} opts
 */
export function mountVendorOnboardingStrip(opts) {
  const host = opts?.host;
  if (!host) return { refresh() {} };
  const vendorId = String(opts.vendorId || "").trim();
  const fetchFn = opts.gatewayFetch || _defaultFetch;
  const getPrefix =
    typeof opts.getActivePrefix === "function" ? opts.getActivePrefix : () => "";

  function _paintBlocker(box, text, pathway) {
    box.appendChild(
      el("div", {
        text,
        style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.85;margin:4px 0",
      }),
    );
    if (pathway) box.appendChild(pathwayButton(pathway[0](), pathway[1]));
  }

  async function refresh() {
    host.querySelector("[data-vendor-onboarding]")?.remove();
    const box = el("div", {
      cls: "vcat-onboarding",
      attrs: { "data-vendor-onboarding": "1" },
      style: "margin:8px 0 10px;padding:8px 10px;border:1px solid #2f4a3f;border-radius:6px;",
    });
    box.appendChild(
      el("div", {
        text: tr("Onboarding & catalog readiness"),
        style: "font-weight:600;font-size:var(--lux-fs-xs, 0.8rem)",
      }),
    );
    host.appendChild(box);
    if (!vendorId) {
      _paintBlocker(box, tr("No vendor selected."), null);
      return;
    }

    let body = null;
    try {
      const r = await fetchFn(READINESS_PATH(vendorId, getPrefix()));
      if (r.status === 404) {
        _paintBlocker(
          box,
          tr("Vendor Catalog is disabled on this gateway, or the vendor is not registered."),
          [() => tr("Open Chat settings →"), { id: "chat" }],
        );
        return;
      }
      if (r.status === 401 || r.status === 403) {
        _paintBlocker(
          box,
          tr("Your sign-in cannot read vendor onboarding on this project."),
          [() => tr("Sign in with Microsoft →"), { id: "chat" }],
        );
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      body = await r.json();
    } catch (e) {
      _paintBlocker(
        box,
        `${tr("Could not load onboarding readiness:")} ${String((e && e.message) || e)}`,
        [() => tr("Open Chat settings →"), { id: "chat" }],
      );
      return;
    }

    const steps = Array.isArray(body?.steps) ? body.steps : [];
    if (!steps.length) {
      _paintBlocker(box, tr("Readiness reading is empty for this vendor."), null);
      return;
    }
    for (const step of steps) {
      const copy = STEP_COPY[step.id] || { title: () => String(step.id || "") };
      const row = el("div", {
        attrs: { "data-onboarding-step": String(step.id || "") },
        style: "display:flex;align-items:baseline;gap:6px;margin:4px 0;font-size:var(--lux-fs-xs, 0.8rem)",
      });
      row.appendChild(
        el("span", {
          text: step.state === "done" ? "✓" : "○",
          attrs: { "aria-hidden": "true" },
        }),
      );
      const wrap = el("span", { style: "flex:1" });
      wrap.appendChild(el("strong", { text: `${copy.title()} — ${_stepStateText(step)}` }));
      wrap.appendChild(
        el("div", {
          text: _stepDetail(step),
          style: "opacity:.8;margin-top:1px",
        }),
      );
      row.appendChild(wrap);
      box.appendChild(row);
      if (step.state === "todo" && copy.fix) {
        const fixRow = el("div", { style: "margin:0 0 4px 16px" });
        fixRow.appendChild(
          el("div", {
            text: copy.fix(),
            style: "font-size:var(--lux-fs-xs, 0.8rem);opacity:.75;margin-bottom:2px",
          }),
        );
        fixRow.appendChild(pathwayButton(copy.pathway[0](), copy.pathway[1]));
        box.appendChild(fixRow);
      }
      if (step.state === "needs_bid") {
        const fixRow = el("div", { style: "margin:0 0 4px 16px" });
        fixRow.appendChild(pathwayButton(tr("Open Versions →"), { id: "versions" }));
        box.appendChild(fixRow);
      }
    }
  }

  void refresh();
  return { refresh };
}

export default { mountVendorOnboardingStrip };
