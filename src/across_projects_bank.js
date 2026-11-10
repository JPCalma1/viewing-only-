/**
 * Across-projects strip for the Components panel.
 *
 * Reads ``GET /v1/part-corpus`` — geometry ``part_type_id``s aggregated from
 * published ``part_index.csv`` files across the book of work. This is NOT the
 * Vendor Catalog (commercial SKUs) and NOT this bid's Parts table.
 *
 * Kept in its own module so ``components_panel.js`` stays under the line budget.
 */

import { pathwayButton } from "./pathway_button.js";
import { friendlyErrorLine } from "./error_messages.js";
import { tr } from "./i18n.js";
import { withoutVersionsOpenLoop } from "./opened_loop_guard.js";
import { corpusReuseLine, corpusReuseUnread } from "./part_corpus_reuse_face.js";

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

async function _gw(path, init = {}) {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, { panel: "across_projects" });
}

const CLASS_LABELS = {
  "corpus-standard": "Across bids",
  catalogue: "Multi-scene",
  reusable: "Reusable",
  bespoke: "Single use",
};

/**
 * @param {{ host: HTMLElement }} opts
 * @returns {{ refresh: () => Promise<void>, dispose: () => void }}
 */
export function mountAcrossProjectsBank({ host }) {
  if (!host) throw new Error("mountAcrossProjectsBank: host required");

  const status = el("div", { cls: "components-corpus-status" });
  const tableHost = el("div", { cls: "components-table-host components-corpus-table-host" });
  host.append(status, tableHost);

  let disposed = false;
  let loading = false;

  function renderEmpty(message, pathway) {
    tableHost.innerHTML = "";
    const wrap = el("div", { cls: "components-corpus-empty" });
    wrap.appendChild(el("p", { text: message }));
    const raw = (Array.isArray(pathway) ? pathway : pathway ? [pathway] : []).filter(Boolean);
    const actions = withoutVersionsOpenLoop(
      raw.map((p) => ({ id: p.payload?.id, label: p.label, payload: p.payload })),
      { id: "decision_space", label: tr("Open Decision Space →") },
    );
    for (const a of actions) {
      wrap.appendChild(pathwayButton(a.label, a.payload || { id: a.id }));
    }
    tableHost.appendChild(wrap);
  }

  function renderTable(parts) {
    tableHost.innerHTML = "";
    const table = el("table", { cls: "components-table" });
    const thead = el("thead");
    const hr = el("tr");
    for (const label of [
      "Part type",
      "IFC",
      "Section",
      "Bids",
      "Instances",
      "Class",
      "STEP",
      "Sample bids",
    ]) {
      hr.appendChild(el("th", { text: label }));
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const p of parts) {
      const trEl = el("tr");
      const step = p.representative_step_rel_path
        ? `Yes (${p.representative_step_bid || "—"})`
        : "—";
      const cells = [
        p.part_type_id || "—",
        p.ifc_type || "—",
        p.section || "—",
        String(p.bid_count ?? 0),
        String(p.total_instances ?? 0),
        CLASS_LABELS[p.corpus_reuse_class] || p.corpus_reuse_class || "—",
        step,
        (p.sample_bids || []).join(", ") || "—",
      ];
      for (const c of cells) trEl.appendChild(el("td", { text: c }));
      tbody.appendChild(trEl);
      const reuse = el("tr");
      reuse.dataset.corpusReuse = String(p.part_type_id || "");
      const reuseCell = el("td", { cls: "components-status", text: corpusReuseLine(p) });
      reuseCell.colSpan = cells.length;
      reuse.appendChild(reuseCell);
      tbody.appendChild(reuse);
    }
    table.appendChild(tbody);
    tableHost.appendChild(table);
    if (parts.some(corpusReuseUnread)) {
      tableHost.appendChild(
        pathwayButton(tr("Open Decision Space →"), { id: "decision_space" }),
      );
    }
  }

  async function refresh() {
    if (disposed || loading) return;
    loading = true;
    status.textContent = tr("Loading parts used across projects…");
    tableHost.innerHTML = "";
    try {
      const r = await _gw("/v1/part-corpus?min_bids=2&limit=100");
      if (r.status === 401 || r.status === 403) {
        status.textContent = tr("Sign in to see parts used across projects.");
        renderEmpty(tr("This view needs an authenticated viewer role."), [
          { label: tr("Open Help →"), payload: { id: "help" } },
          { label: tr("Open Chat settings →"), payload: { id: "chat" } },
        ]);
        return;
      }
      if (!r.ok) {
        status.textContent = friendlyErrorLine(`HTTP ${r.status}`, {
          action: "loading across-projects parts",
        });
        renderEmpty(
          tr("Could not load Library growth. Try again after the gateway is healthy."),
          { label: tr("Open Versions →"), payload: { id: "versions" } },
        );
        return;
      }
      const data = await r.json();
      const parts = Array.isArray(data?.parts) ? data.parts : [];
      const scanned = Number(data?.summary?.bids_scanned || 0);
      if (!parts.length) {
        if (scanned === 0) {
          status.textContent = tr("No published part indexes yet.");
          renderEmpty(
            tr(
              "Across-projects parts appear after bids publish a part_index. Open Versions, pick a bid, and publish — then return here.",
            ),
            { label: tr("Open Versions →"), payload: { id: "versions" } },
          );
        } else {
          status.textContent = tr(
            "No parts recur across two or more bids yet (scanned published indexes).",
          );
          renderEmpty(
            tr(
              "Types that appear in only one bid stay on that bid’s This bid tab. Publish more bids (or re-publish) so matching geometry can show in Library growth.",
            ),
            { label: tr("Open Versions →"), payload: { id: "versions" } },
          );
        }
        return;
      }
      const std = Number(data?.summary?.corpus_standard_parts || 0);
      status.textContent = `${parts.length} part type${parts.length === 1 ? "" : "s"} across ${scanned} published bid${scanned === 1 ? "" : "s"} (${std} in 2+ bids).`;
      renderTable(parts);
    } catch (e) {
      status.textContent = friendlyErrorLine(e, { action: "loading across-projects parts" });
      renderEmpty(
        tr("Gateway unreachable. Check Chat settings, then retry."),
        { label: tr("Open Chat settings →"), payload: { id: "chat" } },
      );
    } finally {
      loading = false;
    }
  }

  return {
    refresh,
    dispose: () => {
      disposed = true;
      host.innerHTML = "";
    },
  };
}
