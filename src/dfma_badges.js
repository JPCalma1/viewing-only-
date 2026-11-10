/**
 * DFMA Badges — compact, always-visible operator readiness pills.
 *
 * Phase 1 of the DFMA 10× roadmap "all-10s" path. Surfaces the kernel's
 * highest-signal fields (release gate, step quality %, procurement match,
 * human-override, runtime tier) as a tight horizontal cluster so an
 * operator can answer "Is this bid currently blocked, and why?" in <2s
 * without opening any drawer.
 *
 * The component is a thin reactive consumer of `window.dfmaKernel`. It
 * also listens to the global event bus as a fallback path (works for MCP
 * drivers that publish state directly without going through the kernel).
 *
 * Pure render + safe pointer-events. No business logic — derivation lives
 * in the kernel where it can be unit tested.
 */

import { firstActionableSosRung } from "./sos_metrics_strip.js";

const STYLE_ID = "luxon-dfma-badges-styles";
const CONTAINER_CLASS = "dfma-badges";

function injectStylesOnce() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .dfma-badges {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      row-gap: 0.3rem;
      flex-wrap: wrap;
      font-family: ui-monospace, monospace;
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1;
      margin-right: 0.5rem;
      padding-right: 0.5rem;
      border-right: 1px solid #3a3d44;
    }
    .dfma-badges:hover {
      filter: brightness(1.03);
    }
  `;
  document.head.appendChild(style);
}

function statusClass(status) {
  const s = String(status || "unknown").toLowerCase();
  if (["pass", "ok", "green", "go"].includes(s)) return "dfma-badge--pass";
  if (["fail", "no-go", "blocked", "red"].includes(s)) return "dfma-badge--fail";
  if (["warning", "warn", "hold", "yellow"].includes(s)) return "dfma-badge--warning";
  if (["queued", "pending", "running"].includes(s)) return "dfma-badge--queued";
  return "dfma-badge--unknown";
}

function humanStatusText(status) {
  const s = String(status || "").toLowerCase();
  if (s === "pass") return "Go";
  if (s === "fail") return "No-go";
  if (s === "warning" || s === "hold") return "Hold";
  if (!s || s === "unknown") return "—";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Derive the list of badges to render from a kernel state object.
 * Pure function — exported separately so Vitest can lock down the contract.
 *
 * @param {object|null} state DFMA coordination state (or null)
 * @returns {Array<{id:string,label?:string,text:string,cls:string,title?:string,onClickAction?:string}>}
 */
export function deriveBadges(state) {
  // Cold / no kernel: paint nothing — Gate: — duplicated identity + posture noise.
  if (!state || typeof state !== "object") {
    return [];
  }

  const out = [];

  const rg = state.releaseGate || {};
  const sos = state.sosLadder || {};
  const sosLabel =
    sos.passCountLabel && sos.passCountLabel !== "—"
      ? sos.passCountLabel
      : sos.rungsPass != null && sos.rungsTotal != null
        ? `${sos.rungsPass}/${sos.rungsTotal}`
        : "";
  const sosStatus = String(sos.status || "").toLowerCase();
  const gateText = sosLabel
    ? `${humanStatusText(rg.status)} · SOS ${sosLabel}`
    : humanStatusText(rg.status);
  // Fold SOS into Gate (surface budget ≤6 pills). Worst of gate vs SOS colours the pill.
  let gateCls = statusClass(rg.status);
  if (sosStatus === "fail") gateCls = statusClass("fail");
  else if (sosStatus === "warning" && gateCls === "dfma-badge--pass") {
    gateCls = statusClass("warning");
  }
  const firstSos = firstActionableSosRung(sos.rungs);
  const onmVal = String(sos.onmBridge?.value || "").trim();
  const finishKinds = Array.isArray(sos.finishKinds?.kinds)
    ? sos.finishKinds.kinds.filter(Boolean)
    : [];
  out.push({
    id: "gate",
    label: "Gate",
    text: gateText,
    cls: gateCls,
    title: [
      `Release gate: ${rg.status || "unknown"}`,
      rg.lastEvaluatedAt ? `(evaluated ${rg.lastEvaluatedAt})` : "",
      "· click → Platform Command (Approve in Withdraw clears the gate)",
      sosLabel
        ? `· SOS ${sosLabel} (${sosStatus || "unknown"}) — Spine of Spine / Interior DFMA ASG (ONM = ②→③; parts = STEP atoms)`
        : "",
      firstSos ? `· first ${firstSos.status}: ${firstSos.label}` : "",
      onmVal && onmVal !== "named" ? `· ONM=${onmVal}` : "",
      finishKinds.length
        ? `· finish/texture: ${finishKinds.slice(0, 4).join(",")}`
        : "",
      sos.notes || "",
    ]
      .filter(Boolean)
      .join(" "),
    onClickAction: "open-manufacturing",
  });

  if (rg.humanOverrideRequired) {
    out.push({
      id: "human",
      label: "",
      text: "Human override",
      cls: "dfma-badge--human",
      title:
        "Human override required — Platform Command pathways; Approve in Withdraw (approver + notes)",
      onClickAction: "open-manufacturing",
    });
  }

  // S12 c6 — every badge deep-links to the surface that explains/acts on it
  // (was: only the gate badge was clickable; the rest were dead-ends).
  const step = state.lanes?.step_logic_generate;
  if (step && step.status !== "unknown") {
    const pct = typeof step.qualityPercent === "number" ? `${step.qualityPercent}%` : humanStatusText(step.status);
    out.push({
      id: "step",
      label: "Step",
      text: pct,
      cls: statusClass(step.status),
      title: `Step logic lane: ${step.status}${step.summary ? ` — ${step.summary}` : ""} — click to open STEP Decisions`,
      onClickAction: "open-step_decisions",
    });
  }

  const fab = state.lanes?.fabrication_scene_model;
  if (fab && fab.status !== "unknown") {
    out.push({
      id: "fab",
      label: "Fab",
      text: humanStatusText(fab.status),
      cls: statusClass(fab.status),
      title: `Fabrication scene lane: ${fab.status}${fab.summary ? ` — ${fab.summary}` : ""} — click to open Deliverables`,
      onClickAction: "open-withdraw",
    });
  }

  const proc = state.lanes?.procurement_intelligence;
  if (proc && proc.status !== "unknown") {
    const pct =
      typeof state.signals?.procurementPrimaryMatchPercent === "number"
        ? `${state.signals.procurementPrimaryMatchPercent}%`
        : humanStatusText(proc.status);
    out.push({
      id: "proc",
      label: "Proc",
      text: pct,
      cls: statusClass(proc.status),
      title: `Procurement intelligence: ${proc.status}${proc.summary ? ` — ${proc.summary}` : ""} — click to open Purchase Orders`,
      onClickAction: "open-procurement",
    });
  }

  // S12 c8 — staleness folds INTO the tier badge as a variant instead of a
  // 7th pill, restoring the inventory §3 cap (≤6). The notification icon's
  // system-health dot mirrors the same tier/stale state (§5).
  const rt = state.runtime || {};
  const staleSuffix = rt.stale ? " · stale" : "";
  const staleTitle = rt.stale
    ? ` — DATA IS STALE${rt.staleReason ? ` (${rt.staleReason})` : ""}`
    : "";
  if (rt.tier === "tier-2") {
    out.push({
      id: "tier",
      label: "",
      text: `Tier-2 live${staleSuffix}`,
      cls: rt.stale ? "dfma-badge--stale" : "dfma-badge--tier2",
      title: `Connected to live gateway (Tier-2)${staleTitle} — click to open governance metrics`,
      onClickAction: "open-ea",
    });
  } else {
    out.push({
      id: "tier",
      label: "",
      text: `${rt.gatewayConfigured ? "Tier-1" : "Tier-1 (mocked)"}${staleSuffix}`,
      cls: rt.stale ? "dfma-badge--stale" : "dfma-badge--tier1",
      title:
        (rt.gatewayConfigured
          ? "Tier-1 — local/mock data with gateway configured"
          : "Tier-1 — gateway not configured; mocked data only") +
        `${staleTitle} — click to open governance metrics`,
      onClickAction: "open-ea",
    });
  }

  return out;
}

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.cls) node.className = opts.cls;
  if (opts.text != null) node.textContent = opts.text;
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

function toneFromCls(cls) {
  const t = String(cls || "").replace(/^dfma-badge--/, "");
  return t || "unknown";
}

function renderBadges(container, badges, { onAction } = {}) {
  if (!container) return;
  container.innerHTML = "";
  for (const b of badges) {
    const node = el("span", {
      title: b.title || "",
      attrs: {
        "data-dfma-badge": b.id,
        "data-dfma-tone": toneFromCls(b.cls),
        ...(b.onClickAction ? { role: "button", tabindex: "0" } : {}),
      },
    });
    node.setAttribute("class", "luxon-pill");
    if (b.label) node.appendChild(el("span", { cls: "dfma-read-label", text: b.label + ":" }));
    node.appendChild(document.createTextNode(b.text));
    if (b.onClickAction && typeof onAction === "function") {
      node.addEventListener("click", () => onAction(b.onClickAction, b));
      node.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          onAction(b.onClickAction, b);
        }
      });
    }
    container.appendChild(node);
  }
}

/**
 * Mount the badge cluster into a container.
 * The component subscribes to window.dfmaKernel (if present) AND to the
 * global event bus topic "dfma:coordination_state_updated" as a fallback.
 *
 * @param {HTMLElement} parent - container to render into
 * @param {object} [opts]
 * @param {(action:string, badge:object) => void} [opts.onAction] - click handler
 * @returns {{ dispose: () => void, refresh: () => void }}
 */
export function mountDfmaBadges(parent, opts = {}) {
  if (!parent) return { dispose: () => {}, refresh: () => {} };
  injectStylesOnce();

  const container = el("div", {
    cls: CONTAINER_CLASS,
    attrs: { "aria-label": "DFMA readiness badges", role: "group" },
  });
  parent.appendChild(container);

  const onAction =
    typeof opts.onAction === "function"
      ? opts.onAction
      : (action) => {
          // Generic "open-<drawerId>" actions (S12 c6) — every badge routes
          // through the spine-aware host opener.
          const m = /^open-(.+)$/.exec(String(action || ""));
          if (m && typeof opts.host?.openDrawer === "function") {
            opts.host.openDrawer(m[1]);
          }
        };

  function update(state) {
    renderBadges(container, deriveBadges(state), { onAction });
  }

  // Seed render from whatever the kernel already has.
  const kernel = (typeof window !== "undefined" && window.dfmaKernel) || null;
  update(kernel ? kernel.getCurrent() : null);

  const unsubs = [];
  if (kernel && typeof kernel.subscribe === "function") {
    unsubs.push(kernel.subscribe((state) => update(state)));
  }
  if (typeof window !== "undefined" && window.eventBus && typeof window.eventBus.subscribe === "function") {
    unsubs.push(
      window.eventBus.subscribe("dfma:coordination_state_updated", (payload) => {
        update(payload?.state || payload);
      })
    );
  }

  return {
    dispose() {
      for (const u of unsubs) {
        try {
          u && u();
        } catch {
          /* ignore */
        }
      }
      container.remove();
    },
    refresh() {
      const k = (typeof window !== "undefined" && window.dfmaKernel) || null;
      update(k ? k.getCurrent() : null);
    },
  };
}

export default { mountDfmaBadges, deriveBadges };
