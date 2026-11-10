/**
 * LEED material coverage strip for the Components panel.
 *
 * Reads ``GET /v1/leed/coverage?prefix=`` — project LEED/WELL needs × part
 * material evidence. Honest empty / flag-off states; never invents scores.
 */

import { pathwayButton } from "./pathway_button.js";
import { friendlyErrorLine } from "./error_messages.js";
import { tr } from "./i18n.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { withoutVersionsOpenLoop } from "./opened_loop_guard.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { bidContext } from "./state/stores.js";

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

let _gwFn;
async function _gw(path, getOpenBid = "") {
  const fn = _gwFn || (_gwFn = (await import("./gateway/client.js")).gatewayFetch);
  return fn(path, {}, { getOpenBid, panel: "leed_coverage" });
}

function _activePrefix() {
  const ctx = bidContext.get?.() || null;
  return String(
    prefixFromBidContext(ctx) || ctx?.keyPrefix || ctx?.key_prefix || ctx?.prefix || "",
  ).trim();
}

/**
 * @param {{ host: HTMLElement }} opts
 */
export function mountLeedCoverageStrip({ host }) {
  if (!host) throw new Error("mountLeedCoverageStrip: host required");

  const status = el("div", { cls: "components-leed-status" });
  const body = el("div", { cls: "components-leed-body" });
  host.append(status, body);

  let disposed = false;
  let loading = false;
  let unsub = null;

  function renderEmpty(message, pathway) {
    body.innerHTML = "";
    const wrap = el("div", { cls: "components-leed-empty" });
    wrap.appendChild(el("p", { text: message }));
    const raw = (Array.isArray(pathway) ? pathway : pathway ? [pathway] : []).filter(Boolean);
    const actions = withoutVersionsOpenLoop(
      raw.map((p) => ({ id: p.payload?.id, label: p.label, payload: p.payload })),
      { id: "ea", label: tr("Open Bid Review →") },
    );
    for (const a of actions) {
      wrap.appendChild(pathwayButton(a.label, a.payload || { id: a.id }));
    }
    body.appendChild(wrap);
  }

  function renderCoverage(data) {
    body.innerHTML = "";
    const summary = data.summary || {};
    const pct = summary.coverage_pct;
    const head = el("div", { cls: "components-leed-summary" });
    if (pct == null) {
      head.textContent = tr(
        "No measurable LEED material cells yet (needs + parts with evidence keys).",
      );
    } else {
      head.textContent = `LEED material evidence: ${pct}% of measurable part×need cells met (${summary.met_cells || 0} met · ${summary.missing_cells || 0} missing · ${summary.unknown_cells || 0} unknown).`;
    }
    body.appendChild(head);

    const needs = Array.isArray(data.needs) ? data.needs : [];
    const materialNeeds = needs.filter((n) => n.evidence_key);
    if (materialNeeds.length) {
      const list = el("ul", { cls: "components-leed-needs" });
      for (const n of materialNeeds.slice(0, 12)) {
        const roll = n.part_rollups || {};
        const li = el("li", {
          text: `${n.program || "LEED"} · ${n.subject || n.requirement_type}: met ${roll.met || 0} / missing ${roll.missing || 0} / unknown ${roll.unknown || 0}`,
        });
        list.appendChild(li);
      }
      body.appendChild(list);
    }

    const parts = (Array.isArray(data.parts) ? data.parts : []).filter(
      (p) => Array.isArray(p.needs) && p.needs.some((x) => x.status === "missing" || x.status === "unknown"),
    );
    if (parts.length) {
      const table = el("table", { cls: "components-table" });
      const thead = el("thead");
      thead.appendChild(
        el("tr", {}, [
          el("th", { text: tr("Part type") }),
          el("th", { text: tr("Missing / unknown") }),
        ]),
      );
      table.appendChild(thead);
      const tbody = el("tbody");
      for (const p of parts.slice(0, 40)) {
        const gaps = (p.needs || [])
          .filter((x) => x.status === "missing" || x.status === "unknown")
          .map((x) => `${x.subject} (${x.status})`)
          .join("; ");
        tbody.appendChild(
          el("tr", {}, [
            el("td", { text: p.part_type_id || "—" }),
            el("td", { text: gaps || "—" }),
          ]),
        );
      }
      table.appendChild(tbody);
      body.appendChild(table);
    }

    const actions = el("div", { cls: "components-leed-actions" });
    actions.appendChild(
      pathwayButton(tr("Filter This bid — LEED met →"), {
        id: "components",
        view: "parts",
        leedFilter: "met",
      }),
    );
    actions.appendChild(
      pathwayButton(tr("Open Bid Review →"), { id: "ea", focus: "sustainability" }),
    );
    actions.appendChild(pathwayButton(tr("Open Vendors →"), { id: "vendor_catalog" }));
    body.appendChild(actions);
  }

  async function refresh() {
    if (disposed || loading) return;
    const prefix = _activePrefix();
    if (!prefix) {
      status.textContent = tr("Open a published bid to see LEED material coverage.");
      renderEmpty(tr("LEED coverage is bid-scoped. Open Versions, pick a snapshot, then return here."), {
        label: tr("Open Versions →"),
        payload: { id: "versions" },
      });
      return;
    }
    loading = true;
    status.textContent = tr("Loading LEED material coverage…");
    body.innerHTML = "";
    try {
      const r = await _gw(
        `/v1/leed/coverage?prefix=${encodeURIComponent(prefix)}`,
        _activePrefix,
      );
      if (r.status === 404) {
        status.textContent = tr("LEED coverage is not enabled on this gateway.");
        renderEmpty(
          tr(
            "Ask an admin to turn on LEED coverage, or review sustainability proposals in Bid Review.",
          ),
          { label: tr("Open Bid Review →"), payload: { id: "ea" } },
        );
        return;
      }
      if (r.status === 401 || r.status === 403) {
        status.textContent = tr("Sign in to see LEED material coverage.");
        renderEmpty(tr("This view needs an authenticated viewer role."), [
          { label: tr("Open Help →"), payload: { id: "help" } },
          { label: tr("Open Chat settings →"), payload: { id: "chat" } },
        ]);
        return;
      }
      if (!r.ok) {
        status.textContent = friendlyErrorLine(`HTTP ${r.status}`, {
          action: "loading LEED coverage",
        });
        renderEmpty(tr("Could not load LEED coverage. Try again when the gateway is healthy."), {
          label: tr("Open Versions →"),
          payload: { id: "versions" },
        });
        return;
      }
      const data = await r.json();
      const needCount = Number(data?.summary?.need_count || 0);
      const partCount = Number(data?.summary?.part_count || 0);
      if (!needCount && !partCount) {
        status.textContent = tr("No LEED needs or part index on this bid yet.");
        renderEmpty(
          tr(
            "Publish a bid with sustainability proposals (Bid Review) and a part_index, then return here. Accept needs as an approver to lock project LEED obligations.",
          ),
          { label: tr("Open Bid Review →"), payload: { id: "ea" } },
        );
        return;
      }
      if (!needCount) {
        status.textContent = tr("Part index loaded; no LEED/WELL needs yet.");
        renderEmpty(
          tr(
            "Open Bid Review → Sustainability to see extracted LEED/WELL proposals. An approver can accept them into committed LEED requirements.",
          ),
          { label: tr("Open Bid Review →"), payload: { id: "ea" } },
        );
        return;
      }
      status.textContent =
        data.needs_source === "accepted"
          ? tr("Showing accepted LEED requirements for this bid.")
          : tr("Showing pending sustainability proposals (not yet accepted).");
      renderCoverage(data);
    } catch (e) {
      if (e?.code === "bid_moved") return;
      status.textContent = friendlyErrorLine(e, { action: "loading LEED coverage" });
      renderEmpty(tr("Gateway unreachable. Check Chat settings, then retry."), {
        label: tr("Open Chat settings →"),
        payload: { id: "chat" },
      });
    } finally {
      loading = false;
    }
  }

  if (typeof subscribeBidContext === "function") {
    unsub = subscribeBidContext({
      isVisible: () => host.isConnected && !host.hidden,
      refresh,
    });
  }

  let unsubPulse = null;
  try {
    const bus = typeof window !== "undefined" ? window.eventBus : null;
    if (bus && typeof bus.subscribe === "function") {
      unsubPulse = bus.subscribe("decision:row_added", () => {
        if (disposed) return;
        if (!host.isConnected || host.hidden) return;
        void refresh();
      });
    }
  } catch {
    /* pulse is best-effort */
  }

  return {
    refresh,
    dispose: () => {
      disposed = true;
      try {
        unsub?.();
      } catch {
        /* best-effort */
      }
      try {
        if (typeof unsubPulse === "function") unsubPulse();
      } catch {
        /* best-effort */
      }
      host.innerHTML = "";
    },
  };
}
