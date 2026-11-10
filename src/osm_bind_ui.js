/**
 * OSM → Form · Formless · Fix bind control — Platform Command (Unbound glance).
 *
 * GET  /v1/osm-fff/binds?prefix=
 * POST /v1/osm-fff/binds  { key_prefix, scope_line_id, family_id, modality }
 *
 * Pick an unbound OSM row, choose a family + modality target, POST, refresh.
 * Server is the authority; this surface only shapes the bind button.
 */

import { resolveGatewayAuth } from "./gateway_settings.js";
import { bidContext } from "./state/stores.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { parseDelimited } from "./lib/csv.js";
import { fetchArtifactText } from "./workspace/artifact_source.js";
import { normalizeSourcingClass } from "./scope_table_filters.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";

const MODALITIES = ["form", "formless", "fix"];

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

export function activeBidPrefix(ctx = {}) {
  if (typeof ctx.getPrefix === "function") {
    const fromFn = String(ctx.getPrefix() || "").trim();
    if (fromFn) return fromFn;
  }
  const bid = bidContext.get?.() || {};
  return String(bid.keyPrefix || bid.key_prefix || bid.prefix || "").trim();
}

/** Shared gateway GET/POST (same shape as Platform Command / procurement). */
export async function defaultOsmBindGatewayFetch(path, init = {}) {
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

export function osmBindsPath(prefix) {
  return `/v1/osm-fff/binds?prefix=${encodeURIComponent(String(prefix || "").trim())}`;
}

/** Stable OSM line id — prefer an authored scope_line_id, else the matrix keys. */
export function scopeLineIdFromRow(row = {}) {
  return String(
    row.scope_line_id ||
      row.boq_line_id ||
      row.scope_key ||
      row.schedule_row_id ||
      row.item_code ||
      "",
  ).trim();
}

export function isOsmScopeRow(row = {}) {
  const raw = row.sourcing_class || row.supply_by || row.supplied_by || row.supply_responsibility || "";
  return normalizeSourcingClass(raw) === "osm";
}

export function unboundOsmRows(osmRows, binds) {
  const bound = new Set(
    (Array.isArray(binds) ? binds : [])
      .map((b) => String(b?.scope_line_id || "").trim())
      .filter(Boolean),
  );
  return (Array.isArray(osmRows) ? osmRows : []).filter((row) => {
    const sourced = Boolean(
      row?.sourcing_class || row?.supply_by || row?.supplied_by || row?.supply_responsibility,
    );
    if (sourced && !isOsmScopeRow(row)) return false;
    const id = scopeLineIdFromRow(row);
    return id && !bound.has(id);
  });
}

export function familyTargetsFromMasterlist(masterlist) {
  const rows = Array.isArray(masterlist?.rows)
    ? masterlist.rows
    : Array.isArray(masterlist)
      ? masterlist
      : [];
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    const family_id = String(r?.family_id || r?.id || "").trim();
    if (!family_id || seen.has(family_id)) continue;
    seen.add(family_id);
    out.push({
      family_id,
      label: String(r.label || r.family_name || family_id).trim() || family_id,
      modality: String(r.modality || "").trim().toLowerCase(),
    });
  }
  return out;
}

export function formatOsmBindResult(data = {}) {
  const bind = data.bind && typeof data.bind === "object" ? data.bind : data;
  const line = String(bind.scope_line_id || "").trim() || "—";
  const family = String(bind.family_id || "").trim() || "—";
  const modality = String(bind.modality || "").trim() || "—";
  return tr("Bound {line} → {family} ({modality}).")
    .replace("{line}", line)
    .replace("{family}", family)
    .replace("{modality}", modality);
}

function _scopeMatrixUrl(opts = {}) {
  if (opts.scopeMatrixCsv) return String(opts.scopeMatrixCsv).trim();
  const bid = bidContext.get?.() || {};
  const viewer = bid.viewer && typeof bid.viewer === "object" ? bid.viewer : {};
  const artifacts = viewer.outputArtifacts && typeof viewer.outputArtifacts === "object" ? viewer.outputArtifacts : {};
  return String(
    artifacts.scopeMatrixCsv || viewer.scopeMatrixCsv || bid.scopeMatrixCsvUrl || "",
  ).trim();
}

export async function loadOsmRowsFromScope(opts = {}) {
  if (typeof opts.listOsmRows === "function") {
    const got = await opts.listOsmRows();
    return Array.isArray(got) ? got : [];
  }
  if (Array.isArray(opts.osmRows)) return opts.osmRows;
  const url = _scopeMatrixUrl(opts);
  if (!url) return [];
  const fetchText = opts.fetchArtifactText || fetchArtifactText;
  const res = await fetchText(url);
  if (!res || !res.ok || !res.text) return [];
  const rows = parseDelimited(res.text, { maxRows: 5000 }).rows || [];
  return rows.filter(isOsmScopeRow);
}

function _message(statusEl, text, ...pathways) {
  statusEl.replaceChildren();
  if (text) statusEl.appendChild(document.createTextNode(text));
  for (const pathway of pathways) {
    if (!pathway) continue;
    statusEl.appendChild(document.createTextNode(" "));
    statusEl.appendChild(pathway);
  }
}

function _select(attrs, options) {
  const sel = el("select", { cls: "vcat-input", attrs });
  for (const opt of options) {
    const o = document.createElement("option");
    o.value = opt.value;
    o.textContent = opt.label;
    sel.appendChild(o);
  }
  return sel;
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   gatewayFetch?: (path: string, init?: object) => Promise<Response>,
 *   getPrefix?: () => string,
 *   assemblyMasterlist?: object,
 *   osmRows?: object[],
 *   listOsmRows?: () => Promise<object[]>,
 *   scopeMatrixCsv?: string,
 *   fetchArtifactText?: Function,
 *   onBound?: (result: object) => void,
 * }} [opts]
 */
export async function mountOsmBindControl(host, opts = {}) {
  if (!host) return null;
  const prev = host.querySelector(`[data-osm-bind="1"]`);
  if (prev) prev.remove();

  const gatewayFetch = opts.gatewayFetch || defaultOsmBindGatewayFetch;
  const prefix = activeBidPrefix(opts);
  const wrap = el("div", {
    cls: "vcat-accreditation osm-bind-control",
    style:
      "margin:0;padding:8px 10px;border:1px solid var(--lux-border,#30343c);border-radius:7px;background:var(--lux-bg-1,#16181d)",
  });
  wrap.setAttribute("data-osm-bind", "1");
  wrap.appendChild(
    el("div", {
      text: tr("Bind OSM into Form · Formless · Fix"),
      style: "font-size:var(--lux-fs-xs, 0.8rem);text-transform:uppercase;color:var(--lux-text-muted,#9aa1ad)",
    }),
  );
  wrap.appendChild(
    el("p", {
      cls: "vcat-hint",
      text: tr("Owner-supplied lines interface into the three — not a fourth modality."),
      style: "margin:4px 0 6px;font-size:var(--lux-fs-xs, 0.8rem)",
    }),
  );
  const statusEl = el("div", { cls: "vcat-hint", style: "font-size:var(--lux-fs-xs, 0.8rem)" });
  const formEl = el("div");
  wrap.append(statusEl, formEl);
  host.appendChild(wrap);

  if (!prefix) {
    _message(
      statusEl,
      tr("Open a published bid first (Versions)."),
      pathwayButton(tr("Open Versions →"), { id: "versions" }),
    );
    return wrap;
  }

  const paint = async (resultNote) => {
    statusEl.replaceChildren();
    if (resultNote) statusEl.appendChild(el("div", { cls: "vcat-hint", text: resultNote }));
    formEl.replaceChildren();
    let r;
    try {
      r = await gatewayFetch(osmBindsPath(prefix));
    } catch (e) {
      const raw = String(e?.message || e);
      const msg = fetchFailureText("gateway", e);
      if (/Gateway not configured/i.test(raw)) {
        _message(
          statusEl,
          tr("Gateway not configured — open Chat settings to connect."),
          pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        );
        return;
      }
      _message(
        statusEl,
        `${tr("Could not load OSM binds.")} ${msg}`.trim(),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    if (r.status === 404) {
      _message(
        statusEl,
        tr("OSM bind is not enabled on this gateway."),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
      );
      return;
    }
    if (r.status === 401 || r.status === 403) {
      _message(
        statusEl,
        tr("Viewer role required to list OSM binds."),
        pathwayButton(tr("Open Help →"), { id: "help" }),
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
      );
      return;
    }
    if (!r.ok) {
      const detail = await r.text().catch(() => "");
      _message(
        statusEl,
        `${tr("Could not load OSM binds.")} HTTP ${r.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`,
        pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
        pathwayButton(tr("Open Versions →"), { id: "versions" }),
      );
      return;
    }
    const data = await r.json().catch(() => ({}));
    const binds = Array.isArray(data?.binds) ? data.binds : [];
    let osmRows = [];
    try {
      osmRows = await loadOsmRowsFromScope(opts);
    } catch {
      osmRows = [];
    }
    const unbound = unboundOsmRows(osmRows, binds);
    const families = familyTargetsFromMasterlist(opts.assemblyMasterlist);

    if (!osmRows.length && !unbound.length) {
      _message(
        statusEl,
        tr("No OSM line ids on this reading — open Data / Scope (scope_matrix)."),
        pathwayButton(tr("Open Data / Scope →"), { id: "data" }),
      );
      return;
    }
    if (!unbound.length) {
      _message(
        statusEl,
        tr("No unbound OSM lines — all owner-supplied rows are bound, or none are on this reading."),
        pathwayButton(tr("Open Data / Scope →"), { id: "data" }),
      );
      return;
    }
    if (!families.length) {
      _message(
        statusEl,
        tr("No Form · Formless · Fix families yet — Promote or Process so a bind target exists."),
        pathwayButton(tr("Open Loop Monitor →"), { id: "loop_monitor" }),
      );
      return;
    }

    const lineSel = _select(
      { "data-osm-line": "1", "aria-label": tr("Pick an unbound OSM line") },
      unbound.map((row) => {
        const id = scopeLineIdFromRow(row);
        const desc = String(row.description || row.item_code || "").trim();
        return { value: id, label: desc ? `${id} — ${desc}` : id };
      }),
    );
    const famSel = _select(
      { "data-osm-family": "1", "aria-label": tr("Choose target family") },
      families.map((f) => ({
        value: f.family_id,
        label: f.modality ? `${f.label} (${f.modality})` : f.label,
      })),
    );
    const modSel = _select(
      { "data-osm-modality": "1", "aria-label": tr("Choose modality") },
      [
        { value: "form", label: tr("Form") },
        { value: "formless", label: tr("Formless") },
        { value: "fix", label: tr("Fix") },
      ],
    );
    const applyFamilyModality = () => {
      const fam = families.find((f) => f.family_id === famSel.value);
      if (fam && MODALITIES.includes(fam.modality)) modSel.value = fam.modality;
    };
    famSel.addEventListener("change", applyFamilyModality);
    applyFamilyModality();

    const bindBtn = el("button", {
      cls: "step-dec-btn step-dec-btn-approve",
      text: tr("Bind"),
      attrs: { type: "button", "data-osm-bind-submit": "1" },
    });
    bindBtn.addEventListener("click", () => {
      void (async () => {
        const scope_line_id = String(lineSel.value || "").trim();
        const family_id = String(famSel.value || "").trim();
        const modality = String(modSel.value || "").trim().toLowerCase();
        if (!scope_line_id || !family_id || !MODALITIES.includes(modality)) return;
        bindBtn.disabled = true;
        _message(statusEl, tr("Binding…"));
        try {
          const fp = `osm-bind:${prefix}:${scope_line_id}:${family_id}:${modality}`;
          const posted = await gatewayFetch("/v1/osm-fff/binds", {
            method: "POST",
            headers: {
              "Idempotency-Key": keyForRetryableWrite(fp, `osm-bind:${prefix}:${scope_line_id}`),
            },
            body: JSON.stringify({ key_prefix: prefix, scope_line_id, family_id, modality }),
          });
          settleRetryableWrite(fp, posted.status);
          if (posted.status === 404) {
            _message(
              statusEl,
              tr("OSM bind is not enabled on this gateway."),
              pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
            );
            return;
          }
          if (posted.status === 401 || posted.status === 403) {
            _message(
              statusEl,
              tr("Operator role required to bind OSM into Form · Formless · Fix."),
              pathwayButton(tr("Open Help →"), { id: "help" }),
              pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
            );
            return;
          }
          if (!posted.ok) {
            const detail = await posted.text().catch(() => "");
            _message(
              statusEl,
              `${tr("Could not bind this OSM line.")} HTTP ${posted.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`,
              pathwayButton(tr("Open Versions →"), { id: "versions" }),
              pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
            );
            return;
          }
          const result = await posted.json().catch(() => ({}));
          const note = formatOsmBindResult(result);
          try {
            eventBus.publish?.(TOPICS.DECISION_ROW_ADDED, {
              source: "osm_bind",
              kind: "osm_fff_bind",
              scopeLineId: scope_line_id,
              familyId: family_id,
              modality,
              keyPrefix: prefix,
            });
          } catch {
            /* pulse is best-effort */
          }
          if (typeof opts.onBound === "function") opts.onBound(result);
          await paint(note);
        } catch (e) {
          _message(
            statusEl,
            `${tr("Could not bind this OSM line.")} ${fetchFailureText("gateway", e)}`.trim(),
            pathwayButton(tr("Open Chat settings →"), { id: "chat" }),
          );
        } finally {
          bindBtn.disabled = false;
        }
      })();
    });

    const row = el("div", {
      style: "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px",
    });
    row.append(lineSel, famSel, modSel, bindBtn);
    formEl.appendChild(row);
  };

  await paint("");
  return wrap;
}

export default { mountOsmBindControl, unboundOsmRows, formatOsmBindResult };
