/**
 * Box G — Scene (read-only 3D model summary + BOQ↔IFC coverage).
 *
 * Mount contract (Boxes A–G sprint §C1):
 *   export function mountSceneBox(rootEl, { eventBus, host, projectId, bidId })
 */

import { hostCurrentBid } from "./bid_prefix.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { pathwayButton } from "./pathway_button.js";
import { attachSceneProposalGlance } from "./viewer_climb_propose.js";
import { eventForBid, startBidEventsLater } from "./bid_event_match.js";
import { TOPICS } from "./event_topics.js";
import { formatBytes, formatDecimal, formatManilaDateTime } from "./format.js";

let _stylesInjected = false;

/**
 * @param {string} tag
 * @param {string} cls
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

/** Blessed pill — setAttribute so className sites stay flat. */
function reading(text, extraCls, attrs) {
  const node = document.createElement("span");
  if (text != null) node.textContent = text;
  node.setAttribute("class", extraCls ? `luxon-pill ${extraCls}` : "luxon-pill");
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  }
  return node;
}

/**
 * @param {string | null | undefined} iso
 * @returns {string}
 */
function formatUploadedAt(iso) {
  return formatManilaDateTime(iso);
}

/**
 * @param {{ min?: number[], max?: number[] } | null | undefined} bbox
 * @returns {string | null}
 */
function formatBoundingBoxM(bbox) {
  if (!bbox || !Array.isArray(bbox.min) || !Array.isArray(bbox.max)) return null;
  const [x0, y0, z0] = bbox.min.map((n) => Number(n));
  const [x1, y1, z1] = bbox.max.map((n) => Number(n));
  if (![x0, y0, z0, x1, y1, z1].every((n) => Number.isFinite(n))) return null;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const dz = Math.abs(z1 - z0);
  return `${formatDecimal(dx, 1)}×${formatDecimal(dy, 1)}×${formatDecimal(dz, 1)} m`;
}

/**
 * @param {number} pct
 * @returns {"scene-box-cov-ok" | "scene-box-cov-warn" | "scene-box-cov-fail"}
 */
function coveragePillClass(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return "scene-box-cov-ok";
  if (n < 40) return "scene-box-cov-fail";
  if (n < 70) return "scene-box-cov-warn";
  return "scene-box-cov-ok";
}

/**
 * @param {object} host
 * @param {{ level?: string, message: string, meta?: object }} spec
 */
function notifyHost(host, spec) {
  if (!host || typeof host.notify !== "function") return;
  host.notify({
    level: spec.level || "warn",
    message: spec.message,
    meta: spec.meta,
  });
}

function requestOpenFilesPanel(eventBus) {
  const payload = { id: "files" };
  if (eventBus && typeof eventBus.publish === "function") {
    eventBus.publish("request:open_panel", payload);
    return;
  }
  const winBus = typeof window !== "undefined" ? window.eventBus : null;
  if (winBus && typeof winBus.publish === "function") {
    winBus.publish("request:open_panel", payload);
    return;
  }
  import(/* @vite-ignore */ "./event_bus.js")
    .then((mod) => mod.publish?.("request:open_panel", payload))
    .catch(() => {});
}

/**
 * @param {string} projectId
 * @param {string} bidId
 * @returns {Promise<{ ok: true, body: object } | { ok: false, status: number }>}
 */
async function fetchScene(projectId, bidId) {
  const auth = await resolveGatewayAuth();
  if (!auth.configured) {
    return { ok: false, status: 0 };
  }
  const path =
    `/v1/projects/${encodeURIComponent(projectId)}/bids/${encodeURIComponent(bidId)}/scene`;
  const r = await fetchWithDeadline(gatewayUrl(path), {
    mode: "cors",
    cache: "no-store",
    headers: { Authorization: auth.authorization },
  });
  if (!r.ok) {
    return { ok: false, status: r.status };
  }
  const body = await r.json();
  return { ok: true, body: body && typeof body === "object" ? body : {} };
}

function injectStylesOnce() {
  if (_stylesInjected) return;
  _stylesInjected = true;
  const style = document.createElement("style");
  style.id = "scene-box-styles";
  style.textContent = `.scene-box-root{display:flex;flex-direction:column;gap:0.32rem;min-width:0;min-height:0;padding:0;font-size:var(--lux-fs-sm, 0.875rem);color:#e8eaed;background:transparent;border:none}.scene-box-state{color:#b9c1cc;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.3}.scene-box-state--error{color:var(--lux-act-fg,#ff9a9a)}.scene-box-state--empty{color:#9bd3ff;cursor:pointer}.scene-box-state--empty:hover{text-decoration:underline}.scene-box-state--empty:focus-visible{outline:2px solid #4a90e2;outline-offset:2px;border-radius:var(--lux-r-ctl,3px)}.scene-box-header{display:flex;flex-direction:column;gap:0.08rem;min-width:0}.scene-box-title{font-weight:600;color:#fff;font-size:var(--lux-fs-sm, 0.875rem);line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.scene-box-meta{color:#9aa3af;font-size:var(--lux-fs-xs, 0.8rem);line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.scene-box-chips{display:flex;flex-wrap:wrap;align-items:center;gap:0.2rem;min-width:0}.scene-box-cov{display:flex;flex-wrap:wrap;align-items:center;gap:0.25rem;min-width:0}.scene-box-cov-label{color:#b9c1cc;font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;flex:0 0 auto}.scene-box-other{font-size:var(--lux-fs-xs, 0.8rem);color:#b9c1cc}.scene-box-other summary{cursor:pointer;color:#d0d6df;user-select:none}.scene-box-other-row{display:flex;justify-content:space-between;gap:0.45rem;padding:0.16rem 0.2rem;border-bottom:1px solid #2e3238;cursor:pointer;min-width:0;font-size:var(--lux-fs-xs, 0.8rem)}.scene-box-other-row>span:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.scene-box-other-row>span:last-child{flex:0 0 auto;color:#8a8f9a;font-family:ui-monospace,monospace;font-size:var(--lux-fs-xs, 0.8rem)}.scene-box-other-row:hover{color:#fff}.scene-box-other-row:last-child{border-bottom:none}.scene-box-other-row.scene-high-readiness{background:rgba(47,122,90,0.12);border-radius:var(--lux-r-ctl,3px);box-shadow:inset 3px 0 0 #2f7a5a;color:#b7f0d2}`;
  document.head.appendChild(style);
}

/**
 * @param {HTMLElement} rootEl
 * @param {{ eventBus?: object, host?: object, projectId?: string, bidId?: string }} opts
 * @returns {{ dispose: () => void }}
 */
export function mountSceneBox(rootEl, { eventBus, host, projectId, bidId } = {}) {
  injectStylesOnce();

  if (!rootEl || typeof rootEl.appendChild !== "function") {
    return { dispose: () => {} };
  }

  rootEl.replaceChildren();
  const card = el("div", "scene-box-root");
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "3D scene");
  rootEl.appendChild(card);

  let disposed = false;
  let sceneChangedUnsub = () => {};
  let bidEventUnsub = () => {};
  let lastErrorNotified = false;

  const renderLoading = () => {
    card.replaceChildren(el("div", "scene-box-state", "Loading scene…"));
  };

  const renderError = (status) => {
    const msg =
      status === 0
        ? "Not connected — open Chat → Settings and set Service URL + access token."
        : status === 404
          ? "This Scene card is for IFC inventory (not used in flat MDCC). For STEP: Versions → Open — look at the main 3D canvas, not this card."
          : `Scene unavailable (HTTP ${status}).`;
    const node = el("div", "scene-box-state scene-box-state--error", msg);
    node.appendChild(
      pathwayButton(
        status === 0 ? "Open Chat settings →" : "Open Versions →",
        { id: status === 0 ? "chat" : "versions" },
      ),
    );
    card.replaceChildren(node);
  };

  const renderFlatOrStepHint = (hint) => {
    const node = el(
      "div",
      "scene-box-state scene-box-state--empty",
      String(hint || "").trim() ||
        "For STEP: Versions → Open — mesh is on the main 3D canvas (this card is IFC-only).",
    );
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.style.cursor = "pointer";
    const openVersions = () => {
      try {
        eventBus?.publish?.("request:open_panel", { id: "versions" });
      } catch {
        /* ignore */
      }
    };
    node.addEventListener("click", openVersions);
    node.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openVersions();
      }
    });
    card.replaceChildren(node);
  };

  const renderEmpty = () => {
    const node = el(
      "div",
      "scene-box-state scene-box-state--empty",
      "No IFC scene on this card — for STEP use Versions → Open (main canvas).",
    );
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", "Open Files panel to upload IFC");
    node.style.cursor = "pointer";
    node.addEventListener("click", () => requestOpenFilesPanel(eventBus));
    node.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        requestOpenFilesPanel(eventBus);
      }
    });
    card.replaceChildren(node);
  };

  /**
   * @param {object} body
   */
  const renderScene = (body) => {
    const active = body.active && typeof body.active === "object" ? body.active : null;
    if (!active) {
      renderEmpty();
      return;
    }

    const fragments = [];
    const header = el("div", "scene-box-header");
    const title = el("span", "scene-box-title", String(active.filename || "3D model"));
    const metaParts = [];
    if (active.schema_version) metaParts.push(String(active.schema_version));
    if (active.kind) metaParts.push(String(active.kind).toUpperCase());
    metaParts.push(formatUploadedAt(active.uploaded_at));
    metaParts.push(formatBytes(active.size_bytes));
    header.append(title, el("span", "scene-box-meta", metaParts.join(" · ")));
    fragments.push(header);

    const chips = el("span", "scene-box-chips");
    const geom = active.geometry && typeof active.geometry === "object" ? active.geometry : {};
    if (geom.spaces != null) {
      chips.appendChild(reading(`spaces: ${geom.spaces}`));
    }
    if (geom.components != null) {
      chips.appendChild(reading(`components: ${geom.components}`));
    }
    const bboxLabel = formatBoundingBoxM(geom.bounding_box_m);
    if (bboxLabel) {
      chips.appendChild(reading(`bbox: ${bboxLabel}`));
    }
    if (chips.childNodes.length) fragments.push(chips);

    const cov = body.coverage && typeof body.coverage === "object" ? body.coverage : {};
    const total = Number(cov.boq_rows_total) || 0;
    const matched = Number(cov.boq_rows_with_ifc_global_id) || 0;
    const pct = Number.isFinite(Number(cov.coverage_pct))
      ? Number(cov.coverage_pct)
      : total > 0
        ? (matched / total) * 100
        : 0;
    const covRow = el("div", "scene-box-cov");
    covRow.appendChild(el("span", "scene-box-cov-label", "BOQ↔IFC"));
    const covPill = reading(
      `${matched}/${total} (${formatDecimal(pct, 0)}%)`,
      coveragePillClass(pct),
    );
    covPill.setAttribute("role", "status");
    covPill.title = "BOQ rows with ifc_global_id / total BOQ rows";
    covRow.appendChild(covPill);
    fragments.push(covRow);

    const scenes = Array.isArray(body.scenes) ? body.scenes : [];
    const activeName = String(active.filename || "");
    const others = scenes.filter((s) => String(s?.filename || "") !== activeName);
    if (others.length) {
      const details = el("details", "scene-box-other");
      const summary = el("summary", "", `Other scenes (${others.length})`);
      details.appendChild(summary);
      for (const row of others) {
        const line = el("div", "scene-box-other-row");
        const name = String(row.filename || "—");
        const when = formatUploadedAt(row.uploaded_at);
        line.append(el("span", "", name), el("span", "", when));
        line.title = "Open Files panel to switch or upload";
        line.setAttribute("role", "button");
        line.setAttribute("tabindex", "0");
        line.setAttribute("aria-label", `Open Files panel to switch or upload (${name})`);
        line.style.cursor = "pointer";
        line.addEventListener("click", (ev) => {
          ev.preventDefault();
          requestOpenFilesPanel(eventBus);
        });
        line.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            requestOpenFilesPanel(eventBus);
          }
        });
        details.appendChild(line);
      }
      fragments.push(details);
    }

    fragments.push(
      reading(
        "SketchUp users — export to IFC via SketchUp's BIM plugin first; .skp is not ingested natively.",
        "",
        { "data-scene-hint": "" },
      ),
    );

    card.replaceChildren(...fragments);
  };

  const resolveProjectBid = () => {
    const cb = hostCurrentBid(host) || {};
    const project = String(cb.project || projectId || "").trim();
    const bid = String(cb.bid || bidId || "").trim();
    return { project, bid };
  };

  const refresh = async () => {
    if (disposed) return;
    const { project, bid } = resolveProjectBid();
    if (!project || !bid) {
      card.replaceChildren(
        el("div", "scene-box-state", "Open a published bid to view the scene."),
      );
      return;
    }

    renderLoading();
    try {
      const result = await fetchScene(project, bid);
      if (!result.ok) {
        if (!lastErrorNotified && result.status !== 404) {
          notifyHost(host, {
            level: "warn",
            message: "Scene unavailable",
            meta: { status: result.status },
          });
          lastErrorNotified = true;
        }
        renderError(result.status);
        return;
      }
      lastErrorNotified = false;
      const body = result.body || {};
      if (body.mode === "flat_mdcc" || (!body.active && body.hint)) {
        renderFlatOrStepHint(body.hint);
        return;
      }
      renderScene(body);
    } catch {
      if (!lastErrorNotified) {
        notifyHost(host, {
          level: "warn",
          message: "Scene unavailable",
          meta: { status: 0 },
        });
        lastErrorNotified = true;
      }
      renderError(0);
    }
  };

  // EVENT_FACTORY F2: a finished Process on this bid is told on `bid:event` (the stream's own
  // minute tick stands in while it is not streaming), so the card keeps no timer.
  const onBidEvent = (event) => {
    const { project, bid } = resolveProjectBid();
    if (!eventForBid(event, project, bid)) return;
    if (event.fallback || event.resync || (event.journeys || []).includes("pull_process")) void refresh();
  };
  const wireSceneChanged = () => {
    const handler = () => void refresh();
    if (eventBus && typeof eventBus.subscribe === "function") {
      sceneChangedUnsub = eventBus.subscribe("scene:changed", handler);
      eventBus.subscribe("bid:context_changed", handler);
      bidEventUnsub = eventBus.subscribe(TOPICS.BID_EVENT, onBidEvent);
      return;
    }
    import(/* @vite-ignore */ "./event_bus.js")
      .then((mod) => {
        if (disposed || typeof mod.subscribe !== "function") return;
        sceneChangedUnsub = mod.subscribe("scene:changed", handler);
        bidEventUnsub = mod.subscribe(TOPICS.BID_EVENT, onBidEvent);
      })
      .catch(() => {});
  };

  renderLoading();
  void refresh();
  wireSceneChanged();
  void startBidEventsLater();
  try {
    attachSceneProposalGlance({ document: rootEl.ownerDocument || document });
  } catch {
    /* glance is fail-soft — the IFC card still mounts */
  }

  return {
    dispose() {
      disposed = true;
      bidEventUnsub();
      sceneChangedUnsub();
      card.remove();
      rootEl.replaceChildren();
    },
  };
}
