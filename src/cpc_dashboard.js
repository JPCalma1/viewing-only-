/**
 * CPC leftover panel — retired as a taught stage (not an OE climb).
 *
 * Face: CPC_RETIRED_FACE + pathway to Platform Command. Sprint / V&V APIs
 * stay behind a fold (not deleted). Live gateway data only — no placeholders.
 *
 *   * sprints  — GET /v1/cpc/sprints
 *   * sprint   — GET /v1/cpc/sprints/{id}
 *   * V&V      — GET /v1/projects/{p}/bids/{b}/vv-aggregation/sprints/{id}/summary
 *   * V&V rows — GET /v1/projects/{p}/bids/{b}/vv-aggregation/sprints/{id}/aggregations
 */

import { tr } from "./i18n.js";
import { followRegionDock } from "./layout/region_dock.js";
import { parseBidPrefixForViewer } from "./versions_panel.js";
import { pathwayButton, notConnectedStatus } from "./pathway_button.js";
import { resolveActiveBidPrefix } from "./active_bid_prefix.js";
import { CPC_RETIRED_FACE, FFF_WIP_OPEN_LABEL } from "./sos_doctrine.js";
import { keyForRetryableWrite, settleRetryableWrite } from "./idempotency_header.js";

/** Default body for POST /v1/cpc/sprints (admin). Pure — easy to unit-test. */
export function defaultSprintCreatePayload(opts = {}) {
  const start = opts.startDate ? new Date(opts.startDate) : new Date();
  const end = opts.endDate
    ? new Date(opts.endDate)
    : new Date(start.getTime() + 14 * 86_400_000);
  const iso = (d) => d.toISOString().slice(0, 10);
  return {
    name: String(opts.name || `CPC sprint ${iso(start)}`).trim(),
    focus_area: String(opts.focus_area || "general").trim() || "general",
    start_date: iso(start),
    end_date: iso(end),
    objectives: Array.isArray(opts.objectives) ? opts.objectives : [],
    bid_slug: String(opts.bid_slug || "cpc-test").trim() || "cpc-test",
    max_experiments: Number(opts.max_experiments) > 0 ? Number(opts.max_experiments) : 10,
  };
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

async function _gw(path, init = {}, getOpenBid = "", opts = {}) {
  const { gatewayFetch } = await import("./gateway/client.js");
  return gatewayFetch(path, init, {
    getOpenBid,
    panel: "cpc_dashboard",
    idempotencyKey: opts.idempotencyKey,
  });
}

/** V&V color for promotion recommendations. */
export function getVVColor(recommendation) {
  switch (String(recommendation || "").toLowerCase()) {
    case "promote": return "var(--lux-go, #5ec06d)";
    case "iterate": return "var(--lux-gen, #b98cff)";
    case "reject": return "var(--lux-act, #e95c5c)";
    default: return "var(--lux-text-muted, #9aa1ad)";
  }
}

/** V&V color for 0-100 scores. */
export function getVVScoreColor(score) {
  const n = Number(score) || 0;
  if (n >= 90) return "var(--lux-go, #5ec06d)";
  if (n >= 70) return "var(--lux-gen, #b98cff)";
  if (n >= 50) return "var(--lux-teal, #46c7b8)";
  return "var(--lux-act, #e95c5c)";
}

/** Status color for CPC sprints. */
export function getSprintStatusColor(status) {
  switch (String(status || "").toLowerCase()) {
    case "active": return "var(--lux-gen, #b98cff)";
    case "completed": return "var(--lux-go, #5ec06d)";
    case "validating": return "var(--lux-teal, #46c7b8)";
    case "planned": return "var(--lux-text-muted, #9aa1ad)";
    default: return "var(--lux-text-2, #b9c1cc)";
  }
}

/** Status color for CPC experiments. */
function getExperimentStatusColor(status) {
  switch (String(status || "").toLowerCase()) {
    case "success": return "var(--lux-go, #5ec06d)";
    case "failed": return "var(--lux-act, #e95c5c)";
    case "inconclusive": return "var(--lux-gen, #b98cff)";
    default: return "var(--lux-text-muted, #9aa1ad)";
  }
}

const _CARD =
  "padding:12px;border:1px solid var(--lux-border,#2c2f36);border-radius:8px;" +
  "background:var(--lux-bg-1,#16181d);margin-bottom:10px";
const _H4 = "margin:14px 0 8px 0;font-size:var(--lux-fs-sm, 0.875rem);font-weight:600;color:var(--lux-text,#e5e7eb)";
const _MUTED = "color:var(--lux-text-muted,#9aa1ad)";

/**
 * Retired CPC face — Platform Command is the climb. Pure DOM for unit tests.
 * @param {HTMLElement} host
 * @param {{ document?: Document }} [opts]
 * @returns {HTMLElement|null}
 */
export function paintCpcRetiredFace(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  const box = doc.createElement("div");
  box.dataset.cpcRetired = "1";
  box.style.cssText = _CARD;
  const h = doc.createElement("h4");
  h.textContent = tr("CPC — retired");
  h.style.cssText = "margin:0 0 8px;font-size:var(--lux-fs-md, 1rem);font-weight:600";
  const p = doc.createElement("p");
  p.textContent = tr(CPC_RETIRED_FACE);
  p.style.cssText = `margin:0 0 8px;font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};line-height:1.45`;
  box.appendChild(h);
  box.appendChild(p);
  box.appendChild(
    pathwayButton(FFF_WIP_OPEN_LABEL, { id: "manufacturing" }, { document: doc, primary: true }),
  );
  host.appendChild(box);
  return box;
}

function _chip(label, value, color) {
  return el("div", { style: "display:flex;flex-direction:column;gap:2px;min-width:90px" }, [
    el("span", { text: label, style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` }),
    el("span", {
      text: String(value),
      style: `font-size:var(--lux-fs-md, 1rem);font-weight:600;color:${color || "var(--lux-text,#e5e7eb)"}`,
    }),
  ]);
}

function _badge(text, color) {
  return el("span", {
    text,
    style:
      `padding:3px 10px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;` +
      `background:${color}20;color:${color}`,
  });
}

/**
 * Mount the CPC dashboard as a drawer panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} [opts.getActivePrefix]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountCpcDashboardPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, hasRole } = opts || {};
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";
  paintCpcRetiredFace(panelEl);

  // Prefer explicit hasRole (tests / drawer); else probe /v1/me so we never
  // grow frozen drawer.js just to thread the admin gate.
  let _meAdmin = null;
  async function _isAdmin() {
    if (typeof hasRole === "function") return Boolean(hasRole("admin"));
    if (_meAdmin != null) return _meAdmin;
    try {
      const r = await _gw("/v1/me");
      if (!r.ok) {
        _meAdmin = false;
        return false;
      }
      const me = await r.json();
      const roles = Array.isArray(me?.roles_global) ? me.roles_global : [];
      _meAdmin = roles.map(String).includes("admin");
      return _meAdmin;
    } catch {
      _meAdmin = false;
      return false;
    }
  }

  const leftover = el("details", {
    attrs: { "data-cpc-leftover": "1" },
    style: "margin-top:4px",
  });
  leftover.appendChild(el("summary", {
    text: tr("Leftover sprint API (not the climb)"),
    style: `cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
  }));
  const leftoverBody = el("div");
  leftover.appendChild(leftoverBody);
  panelEl.appendChild(leftover);

  const header = el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:10px" }, [
    el("h4", { text: tr("CPC leftover — sprint API"), style: "margin:0;font-size:var(--lux-fs-md, 1rem);font-weight:600" }),
  ]);
  const refreshBtn = el("button", {
    text: tr("Refresh"),
    style: "background:#2a2d35;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 10px;border-radius:4px;cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem)",
  });
  refreshBtn.type = "button";
  header.appendChild(refreshBtn);
  leftoverBody.appendChild(header);

  leftoverBody.appendChild(
    el("div", {
      text: tr("Leftover sprint API — not a taught stage. Clear FFF WIP on Platform Command."),
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin:4px 0 10px`,
    }),
  );

  const statusEl = el("div", { style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px` });
  const errorEl = el("div", {
    style: "display:none;color:#f88;font-size:var(--lux-fs-xs, 0.8rem);padding:8px;background:#3a2020;border-radius:4px;margin-bottom:8px",
  });
  const bodyEl = el("div");
  leftoverBody.appendChild(statusEl);
  leftoverBody.appendChild(errorEl);
  leftoverBody.appendChild(bodyEl);

  function _setStatus(msg) { statusEl.textContent = msg || ""; }
  function _setError(msg) {
    errorEl.textContent = msg || "";
    errorEl.style.display = msg ? "block" : "none";
  }

  function _renderSprintHeader(sprint) {
    const meta = el("div", { style: "display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:var(--lux-fs-xs, 0.8rem)" });
    const status = String(sprint.status || "PLANNED");
    meta.appendChild(_badge(status, getSprintStatusColor(status)));
    if (status === "ACTIVE" && sprint.end_date) {
      const remaining = Math.max(0, Math.ceil((new Date(sprint.end_date) - Date.now()) / 86_400_000));
      meta.appendChild(el("span", { text: `${tr("Days Remaining")}: ${remaining}`, style: _MUTED }));
    }
    if (sprint.focus_area) {
      meta.appendChild(el("span", { text: `${tr("Focus")}: ${sprint.focus_area}`, style: _MUTED }));
    }
    return el("div", { style: _CARD }, [
      el("div", {
        text: sprint.name || sprint.sprint_id || "",
        style: "font-size:var(--lux-fs-md, 1rem);font-weight:600;margin-bottom:6px",
      }),
      meta,
    ]);
  }

  function _renderSprintSummary(summary) {
    if (!summary) return null;
    const rate = Math.round((Number(summary.success_rate) || 0) * 100);
    const row = el("div", { style: "display:flex;gap:16px;flex-wrap:wrap" }, [
      _chip(tr("Experiments"), summary.total_experiments ?? 0),
      _chip(tr("Succeeded"), summary.successful ?? 0, "var(--lux-go, #5ec06d)"),
      _chip(tr("Failed"), summary.failed ?? 0, "var(--lux-act, #e95c5c)"),
      _chip(tr("Inconclusive"), summary.inconclusive ?? 0, "var(--lux-gen, #b98cff)"),
      _chip(tr("Success rate"), `${rate}%`, getVVScoreColor(rate)),
    ]);
    return el("div", { style: _CARD }, [row]);
  }

  function _renderExperiments(experiments) {
    const wrap = el("div");
    wrap.appendChild(el("h4", { text: tr("Recent CPC Experiments"), style: _H4 }));
    if (!experiments.length) {
      wrap.appendChild(el("div", { text: tr("No experiments in this sprint yet."), style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` }));
      return wrap;
    }
    for (const exp of experiments) {
      const right = el("div", { style: "display:flex;align-items:center;gap:8px" });
      right.appendChild(_badge(String(exp.status || "PLANNED"), getExperimentStatusColor(exp.status)));
      const card = el("div", { style: `${_CARD};display:flex;align-items:center;justify-content:space-between;gap:10px` }, [
        el("div", {}, [
          el("div", { text: exp.name || exp.experiment_id || "", style: "font-size:var(--lux-fs-sm, 0.875rem);font-weight:600" }),
          el("div", {
            text: exp.winner_variant
              ? `${tr("Winner")}: ${exp.winner_variant}` +
                (exp.confidence_level != null ? ` (${Math.round(Number(exp.confidence_level) * 100)}%)` : "")
              : tr("No winner determined yet."),
            style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:2px`,
          }),
        ]),
        right,
      ]);
      wrap.appendChild(card);
    }
    return wrap;
  }

  function _renderVV(vvSummary, aggregations, bidLabel) {
    const wrap = el("div");
    wrap.appendChild(el("h4", { text: tr("Validation & Verification Results"), style: _H4 }));
    if (!vvSummary) {
      const empty = el("div", {
        text: tr("Open a published bid to see its V&V aggregation for this sprint."),
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
      });
      empty.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      wrap.appendChild(empty);
      return wrap;
    }
    if (!Number(vvSummary.total_aggregations)) {
      wrap.appendChild(el("div", {
        text: `${tr("No V&V aggregations recorded for this sprint yet.")} (${bidLabel})`,
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
      }));
      return wrap;
    }
    const avg = Math.round(Number(vvSummary.average_combined_score) || 0);
    const promoRate = Math.round((Number(vvSummary.promotion_rate) || 0) * 100);
    wrap.appendChild(
      el("div", { style: _CARD }, [
        el("div", { style: "display:flex;gap:16px;flex-wrap:wrap" }, [
          _chip(tr("Combined V&V Score:"), `${avg}%`, getVVScoreColor(avg)),
          _chip(tr("Promote"), vvSummary.promoted ?? 0, getVVColor("promote")),
          _chip(tr("Iterate"), vvSummary.iterate ?? 0, getVVColor("iterate")),
          _chip(tr("Reject"), vvSummary.rejected ?? 0, getVVColor("reject")),
          _chip(tr("Promotion rate"), `${promoRate}%`, getVVScoreColor(promoRate)),
        ]),
      ]),
    );
    for (const agg of aggregations.slice(0, 20)) {
      const rec = String(agg.promotion_recommendation || "");
      const score = agg.combined_score != null ? `${Math.round(Number(agg.combined_score))}%` : "—";
      wrap.appendChild(
        el("div", { style: `${_CARD};display:flex;align-items:center;justify-content:space-between;gap:10px` }, [
          el("div", {}, [
            el("div", { text: agg.prototype_id || agg.aggregation_id || "", style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600" }),
            el("div", { text: agg.status || "", style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` }),
          ]),
          el("div", { style: "display:flex;align-items:center;gap:10px" }, [
            el("span", { text: score, style: `font-weight:600;color:${getVVScoreColor(agg.combined_score)}` }),
            rec ? _badge(rec.toUpperCase(), getVVColor(rec)) : null,
          ]),
        ]),
      );
    }
    return wrap;
  }

  async function refresh() {
    _setError("");
    _setStatus(tr("Loading CPC data…"));
    bodyEl.innerHTML = "";
    const openBid = () => resolveActiveBidPrefix(getActivePrefix);
    let sprints = [];
    try {
      const r = await _gw("/v1/cpc/sprints", {}, openBid);
      if (r.status === 404) {
        _setStatus("");
        const box = el("div", {
          text: tr("CPC is disabled on this gateway (endpoint not mounted)."),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
        });
        box.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
        bodyEl.appendChild(box);
        return;
      }
      if (r.status === 403) {
        _setStatus("");
        const box = el("div", {
          text: tr("CPC requires a role this account does not have — ask an admin."),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
        });
        box.appendChild(pathwayButton("Open Help →", { id: "help" }));
        bodyEl.appendChild(box);
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      sprints = Array.isArray(body?.sprints) ? body.sprints : [];
    } catch (e) {
      if (e?.code === "bid_moved") return;
      _setStatus("");
      const msg = String(e?.message || e);
      if (/gateway not configured/i.test(msg)) {
        notConnectedStatus(statusEl, tr("Gateway not configured — open Chat settings to connect."));
      } else {
        _setError(`${tr("Failed to load CPC sprints:")} ${msg}`);
      }
      return;
    }

    if (!sprints.length) {
      _setStatus("");
      const admin = await _isAdmin();
      const card = el("div", { style: _CARD }, [
        el("div", { text: tr("No active sprint"), style: "font-size:var(--lux-fs-sm, 0.875rem);font-weight:600;margin-bottom:4px" }),
        el("div", {
          text: admin
            ? tr("No leftover CPC sprints — admin can still create one here. This is not the climb.")
            : tr("No leftover CPC sprints. Clear FFF WIP on Platform Command — leftover API is not the climb."),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:6px`,
        }),
      ]);
      if (admin) {
        const form = el("div", { style: "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px" });
        const nameIn = el("input", {
          attrs: { type: "text", placeholder: tr("Sprint name"), "aria-label": tr("Sprint name") },
          style: "background:#1a1d24;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 8px;border-radius:4px;font-size:var(--lux-fs-xs, 0.8rem);min-width:140px",
        });
        const focusIn = el("input", {
          attrs: { type: "text", placeholder: tr("Focus area"), value: "general", "aria-label": tr("Focus area") },
          style: "background:#1a1d24;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 8px;border-radius:4px;font-size:var(--lux-fs-xs, 0.8rem);min-width:100px",
        });
        const createBtn = el("button", {
          text: tr("Create sprint"),
          style: "background:#2a2d35;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 10px;border-radius:4px;cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem)",
        });
        createBtn.type = "button";
        const createStatus = el("span", { style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` });
        createBtn.addEventListener("click", async () => {
          createBtn.disabled = true;
          createStatus.textContent = tr("Creating…");
          try {
            const parsed = parseBidPrefixForViewer(resolveActiveBidPrefix(getActivePrefix));
            const payload = defaultSprintCreatePayload({
              name: nameIn.value,
              focus_area: focusIn.value,
              bid_slug: parsed?.bid ? `cpc-${parsed.bid}` : "cpc-test",
            });
            const sprintFp = `cpc-sprint:${JSON.stringify(payload)}`;
            const cr = await _gw(
              "/v1/cpc/sprints",
              {
                method: "POST",
                body: JSON.stringify(payload),
              },
              openBid,
              { idempotencyKey: keyForRetryableWrite(sprintFp) },
            );
            settleRetryableWrite(sprintFp, cr.status);
            if (cr.status === 403) throw new Error(tr("Admin role required to create CPC sprints."));
            if (!cr.ok) {
              const detail = await cr.text().catch(() => "");
              throw new Error(`HTTP ${cr.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`);
            }
            createStatus.textContent = tr("Sprint created.");
            await refresh();
          } catch (e) {
            const msg = (e && e.message) || tr("Couldn't create it. Try again.");
            createStatus.textContent = msg;
            if (/Admin role required/i.test(msg)) {
              createStatus.appendChild(pathwayButton("Open Help →", { id: "help" }));
            }
            createBtn.disabled = false;
          }
        });
        form.appendChild(nameIn);
        form.appendChild(focusIn);
        form.appendChild(createBtn);
        form.appendChild(createStatus);
        card.appendChild(form);
      }
      card.appendChild(pathwayButton("Open Decision Space →", { id: "decision_space" }));
      bodyEl.appendChild(card);
      return;
    }

    // Newest sprint first (the list endpoint sorts by created_at desc).
    const head = sprints[0];
    let sprint = head;
    try {
      const r = await _gw(`/v1/cpc/sprints/${encodeURIComponent(head.sprint_id)}`, {}, openBid);
      if (r.ok) {
        const body = await r.json();
        if (body?.sprint) sprint = body.sprint;
      }
    } catch (e) {
      if (e?.code === "bid_moved") return;
      /* fall back to the list stub */
    }

    bodyEl.appendChild(_renderSprintHeader(sprint));
    const summaryCard = _renderSprintSummary(sprint.summary);
    if (summaryCard) bodyEl.appendChild(summaryCard);
    bodyEl.appendChild(_renderExperiments(Array.isArray(sprint.experiments) ? sprint.experiments : []));

    // V&V aggregation lives per bid; use the active bid when one is open.
    const prefix = resolveActiveBidPrefix(getActivePrefix);
    const parsed = parseBidPrefixForViewer(prefix);
    let vvSummary = null;
    let aggregations = [];
    let bidLabel = "";
    if (parsed?.project && parsed?.bid) {
      bidLabel = `${parsed.project}/${parsed.bid}`;
      const base =
        `/v1/projects/${encodeURIComponent(parsed.project)}/bids/${encodeURIComponent(parsed.bid)}` +
        `/vv-aggregation/sprints/${encodeURIComponent(sprint.sprint_id)}`;
      try {
        const [sumRes, aggRes] = await Promise.all([
          _gw(`${base}/summary`, {}, openBid),
          _gw(`${base}/aggregations`, {}, openBid),
        ]);
        if (sumRes.ok) vvSummary = await sumRes.json();
        if (aggRes.ok) {
          const rows = await aggRes.json();
          aggregations = Array.isArray(rows) ? rows : [];
        }
      } catch (e) {
        if (e?.code === "bid_moved") return;
        /* V&V stays in its empty state */
      }
    }
    bodyEl.appendChild(_renderVV(vvSummary, aggregations, bidLabel));
    _setStatus("");
  }

  refreshBtn.addEventListener("click", refresh);

  let didLoad = false;
  leftover.addEventListener("toggle", () => {
    if (leftover.open && !didLoad) {
      didLoad = true;
      refresh();
    }
  });
  const followCpc = (open) => {
    followRegionDock(
      {
        region: "work",
        id: "cpc_dashboard",
        kind: "panel",
        el: panelEl,
        useHidden: false,
        openDatasetKey: "open",
        visibleClass: "visible",
        document: panelEl.ownerDocument,
      },
      open,
      () => import("./layout/region_manager.js"),
    );
  };
  toggleBtn?.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
    followCpc(panelEl.classList.contains("visible"));
  });

  function open() {
    panelEl.classList.add("visible");
    followCpc(true);
  }

  return { open, refresh };
}
