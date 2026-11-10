/**
 * Loop Monitor panel (Understand group) — closed engineering feedback loop health.
 *
 * The primary dashboard for watching the closed loop in action. Live data:
 *
 *   * loop state — POST /v1/runtime/next-step { key_prefix }   (viewer, flag-gated)
 *
 * which returns the fused runtime objective (score / band), the ranked next
 * step, and the remaining queue for the active bid. The flow strip below the
 * score names the loop phases. CPC / PPA chips are leftover labels — not the
 * climb. When the runtime flag is off (404) the panel says so instead of
 * rendering placeholder numbers.
 */

import { tr } from "./i18n.js";
import { processNextPointer } from "./process_next_pointer.js";
import { pathwayButton, notConnectedStatus, connectPathwayButton } from "./pathway_button.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { mountPatternClimbStrip } from "./pattern_climb_handoff.js";
import { mountComponentMappingCard } from "./component_mapping_card.js";
import { resolveBidApiPrefix } from "./bid_api_prefix.js";
import { pathwayForNextAction, bidIsOpened } from "./runtime_waiting_on.js";
import {
  normalizeObjectiveBand,
  plainBand,
  doThisPathwayLabel,
} from "./runtime_plain_labels.js";
import { bidContext, dfmaState, nextActionPlan } from "./state/stores.js";
import { buildPathAhead, PATH_AHEAD_FENCE, PATH_AHEAD_HEAD } from "./visible_climb.js";
import { isSosPatternGreen, LOOP_PHASE_LEFTOVER_FACE } from "./sos_doctrine.js";
import { appendUpstreamSafePathway } from "./sos_upstream_ux.js";
import { markLoopMonitorVisited, onmFamilyOwed } from "./day_one_parts_evidence.js";
import { renderFormlessSpatialAid } from "./formless_spatial_aid.js";
import {
  emptyFabricationInputs,
  emptyInputsHonestyLine,
  emptyInputsPathwayHints,
} from "./empty_inputs_clearance.js";
import { FFF_WIP_OPEN_LABEL, readFffWipStreams } from "./platform_fff_wip.js";
import { streamsFromLoopContext } from "./loop_context_client.js";
import { resolveFffStreamsForPaint } from "./fff_streams_resolve.js";
import { openedClimbPathwayItems } from "./opened_climb_pathways.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { THREE_MONITORS_FACE } from "./three_monitors_face.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { startBidEventsLater } from "./bid_event_match.js";

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.text != null) node.textContent = opts.text;
  if (opts.cls) node.className = opts.cls;
  if (opts.title) node.title = opts.title;
  if (opts.style) node.style.cssText = opts.style;
  for (const c of children) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

async function _gw(path, init = {}) {
  // On the call, so the entry graph does not take the gateway client.
  const { gatewayFetch } = await import("./gateway/client.js");
  try {
    return await gatewayFetch(path, init);
  } catch (err) {
    if (err && err.code === "no_gateway") throw new Error("Gateway not configured.");
    throw err;
  }
}

const _CARD =
  "padding:12px;border:1px solid var(--lux-border,#2c2f36);border-radius:8px;" +
  "background:var(--lux-bg-1,#16181d);margin-bottom:10px";
const _MUTED = "color:var(--lux-text-muted,#9aa1ad)";

function _bandColor(band) {
  switch (normalizeObjectiveBand(band)) {
    case "pass":
      return "var(--lux-go, #5ec06d)";
    case "warning":
      return "var(--lux-check, #f0a14b)";
    case "fail":
      return "var(--lux-act, #e95c5c)";
    default:
      return "var(--lux-text-2, #b9c1cc)";
  }
}

/** Closed-loop strip. CPC / PPA chips are leftover labels — not the climb. */
export const LOOP_FLOW = Object.freeze([
  { label: "RCD", color: "var(--lux-go, #5ec06d)" },
  { label: "Component Mapping", color: "var(--lux-gen, #b98cff)" },
  { label: "Scene Distribution", color: "var(--lux-gen, #b98cff)" },
  { label: "CPC leftover", color: "var(--lux-teal, #46c7b8)", leftover: true },
  { label: "PPA leftover", color: "var(--lux-check, #f0a14b)", leftover: true },
  { label: "Manufacturing", color: "var(--lux-act, #e95c5c)" },
  { label: "Field Learning", color: "var(--lux-text-2, #b9c1cc)" },
  { label: "Updated RCD", color: "var(--lux-go, #5ec06d)" },
]);

function _renderLoopFlow() {
  const flow = el("div", { style: "display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:var(--lux-fs-xs, 0.8rem)" });
  LOOP_FLOW.forEach((comp, i) => {
    // Type says what the note says (UX_UPGRADE_WALK_2026_09_07 P3a): leftover
    // labels read as leftovers — muted, dashed, not lit like a live phase.
    const chip = el("span", {
      text: comp.leftover ? tr(comp.label) : comp.label,
      style: comp.leftover
        ? `padding:2px 8px;border-radius:999px;border:1px dashed var(--lux-border,#3a4250);` +
          `background:transparent;color:var(--lux-text-muted,#9aa1ad);font-weight:500;font-size:var(--lux-fs-xs, 0.8rem)`
        : `padding:3px 9px;border-radius:999px;background:${comp.color}20;color:${comp.color};font-weight:600`,
    });
    if (comp.leftover) chip.dataset.loopLeftoverChip = "1";
    flow.appendChild(chip);
    if (i < LOOP_FLOW.length - 1) {
      flow.appendChild(el("span", { text: "→", style: _MUTED }));
    }
  });
  const note = el("div", {
    text: tr(LOOP_PHASE_LEFTOVER_FACE),
    style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:8px`,
  });
  note.dataset.loopLeftover = "1";
  const card = el("div", { style: _CARD }, [
    el("div", { text: tr("Closed Loop Flow"), style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:8px" }),
    flow,
    note,
    pathwayButton(FFF_WIP_OPEN_LABEL, { id: "manufacturing" }, { primary: true }),
  ]);
  card.dataset.loopFlow = "1";
  return card;
}

function _renderObjective(state) {
  const obj = state?.objective || {};
  const pct = Math.round(Number(obj.percent) || (Number(obj.score) || 0) * 100);
  const token = normalizeObjectiveBand(obj.band);
  const color = _bandColor(obj.band);
  const bandLabel = `${plainBand(token)} (${token === "na" ? "—" : token})`;
  const bar = el("div", { style: "height:8px;background:var(--lux-border,#2c2f36);border-radius:4px;overflow:hidden" }, [
    el("div", { style: `height:100%;width:${Math.min(Math.max(pct, 0), 100)}%;background:${color}` }),
  ]);
  const card = el("div", { style: _CARD }, [
    el("div", { style: "display:flex;align-items:center;justify-content:space-between;margin-bottom:8px" }, [
      el("span", { text: tr("Live objective"), style: "font-size:var(--lux-fs-sm, 0.875rem);font-weight:600" }),
      el("span", {
        text: bandLabel,
        style: `padding:3px 10px;border-radius:999px;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;background:${color}20;color:${color}`,
      }),
    ]),
    bar,
    el("div", { text: `${pct}%`, style: `margin-top:6px;font-size:var(--lux-fs-lg, 1.125rem);font-weight:600;color:${color}` }),
    el("div", {
      text: tr("Same Obj-pill score — Design · Mfg · Proc · Scope."),
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:6px`,
    }),
  ]);
  return card;
}

/**
 * Seal: client nextActionPlan.top wins over server next_step when both exist,
 * so Loop Monitor matches spine autocomplete (one brain).
 * @param {object|null|undefined} state  server /v1/runtime/next-step payload
 * @param {object|null|undefined} [clientTop]  nextActionPlan.top
 */
export function resolveLoopNextStep(state, clientTop = null) {
  const server = state?.next_step && typeof state.next_step === "object" ? state.next_step : null;
  const client = clientTop && typeof clientTop === "object" ? clientTop : null;
  if (client && String(client.title || "").trim()) {
    return {
      source: "client",
      title: String(client.title).trim(),
      why: String(client.detail || "").trim(),
      command: client.command,
      stage: client.stage,
      serverTitle: server ? String(server.title || server.step_id || "").trim() : "",
      clean: false,
    };
  }
  if (state?.clean && !client) {
    return { source: "server", clean: true, title: "", why: "", command: null, stage: null, serverTitle: "" };
  }
  if (server) {
    return {
      source: "server",
      title: String(server.title || server.step_id || "").trim(),
      why: String(server.why || server.note || "").trim(),
      command: server.command,
      stage: server.stage,
      serverTitle: "",
      clean: false,
    };
  }
  return { source: "none", clean: Boolean(state?.clean), title: "", why: "", command: null, stage: null, serverTitle: "" };
}

function _renderNextStep(state, clientTop = null) {
  const wrap = el("div", { style: _CARD });
  wrap.appendChild(el("div", {
    text: tr("Loop position"),
    style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:6px",
  }));
  const resolved = resolveLoopNextStep(state, clientTop);
  let patternGreen = false;
  try {
    patternGreen = isSosPatternGreen(dfmaState.get()?.sosLadder);
  } catch {
    /* optional */
  }
  if (resolved.clean) {
    let familyOwed = false;
    try {
      familyOwed = onmFamilyOwed({ sosLadder: dfmaState.get()?.sosLadder });
    } catch {
      /* store optional */
    }
    wrap.appendChild(el("div", {
      text: !patternGreen
        ? tr("Loop pass complete — no ranked blocker on this bid. Keep Pattern green. ONM stays silent unless a family is owed.")
        : familyOwed
          ? tr("Loop pass complete — Pattern green. A family is owed — Open ONM.")
          : tr("Loop pass complete — Pattern green. FFF gravity pulls what each F lacks on Platform Command. ONM stays silent unless a family is owed."),
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}`,
    }));
    const next = el("div", { style: "margin-top:8px;display:flex;flex-wrap:wrap;gap:6px" });
    if (patternGreen && familyOwed) {
      next.appendChild(
        pathwayButton(tr("Do this: Open ONM →"), { id: "onm" }, { next: true, primary: true }),
      );
      next.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
    } else if (patternGreen) {
      next.appendChild(
        pathwayButton(tr("Do this: Clear FFF WIP on Platform Command →"), { id: "manufacturing" }, {
          next: true,
          primary: true,
        }),
      );
      next.appendChild(pathwayButton(tr("Open ONM →"), { id: "onm" }));
      next.appendChild(pathwayButton(tr("Open RCD →"), { id: "rcd" }));
    } else {
      // Field audit: this used to pathway to Loop Monitor itself — a dead
      // end (Pattern is a server rung, not a button on this panel).
      wrap.appendChild(el("div", {
        text: tr("Pattern is a state, not a button — it goes green when STEP parts and RCD¹ typical layouts land."),
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:4px`,
      }));
      next.appendChild(
        pathwayButton(tr("Do this: Add RCD¹ typical layouts →"), { id: "rcd" }, {
          next: true,
          primary: true,
        }),
      );
      next.appendChild(pathwayButton(tr("Deposit STEP parts →"), { id: "components" }));
    }
    next.appendChild(pathwayButton(doThisPathwayLabel("withdraw"), { id: "withdraw" }));
    wrap.appendChild(next);
  } else if (resolved.title) {
    wrap.appendChild(el("div", { text: resolved.title, style: "font-size:var(--lux-fs-sm, 0.875rem);font-weight:600" }));
    if (resolved.why) {
      wrap.appendChild(el("div", { text: resolved.why, style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:2px` }));
    }
    if (resolved.source === "client" && resolved.serverTitle && resolved.serverTitle !== resolved.title) {
      wrap.appendChild(el("div", {
        text: `${tr("Server loop")}: ${resolved.serverTitle}`,
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:4px`,
      }));
    }
    const path = pathwayForNextAction({
      command: resolved.command,
      stage: resolved.stage,
    });
    if (path?.id && path.id !== "loop_monitor") {
      const actions = el("div", { style: "margin-top:8px" });
      actions.appendChild(
        pathwayButton(doThisPathwayLabel(path.id), path, { primary: true }),
      );
      wrap.appendChild(actions);
    } else if (path?.id === "loop_monitor") {
      const actions = el("div", { style: "margin-top:8px;display:flex;flex-wrap:wrap;gap:6px" });
      actions.appendChild(
        pathwayButton(tr("Do this: Add RCD¹ typical layouts →"), { id: "rcd" }, {
          next: true,
          primary: true,
        }),
      );
      actions.appendChild(pathwayButton(tr("Deposit STEP parts →"), { id: "components" }));
      wrap.appendChild(actions);
    }
  } else {
    wrap.appendChild(el("div", { text: tr("No ranked step available yet."), style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED}` }));
    const dead = el("div", { style: "margin-top:8px;display:flex;flex-wrap:wrap;gap:6px" });
    const opened = bidIsOpened(bidContext.get?.() || null);
    for (const it of openedClimbPathwayItems({ bidOpened: opened, currentPanelId: "loop_monitor" })) {
      if (it.id === "loop_monitor") continue;
      dead.appendChild(
        pathwayButton(tr(it.label), { id: it.id }, {
          primary: Boolean(it.primary),
          next: Boolean(it.next),
          quiet: Boolean(it.quiet),
        }),
      );
    }
    if (!dead.querySelector("[data-pathway]")) {
      dead.appendChild(
        pathwayButton(tr("Do this: Add RCD¹ typical layouts →"), { id: "rcd" }, {
          next: true,
          primary: true,
        }),
      );
      dead.appendChild(pathwayButton(tr("Deposit STEP parts →"), { id: "components" }));
    }
    appendUpstreamSafePathway(dead, {
      panelId: "onm",
      label: tr("Open ONM →"),
      patternGreen,
      pathwayButton,
    });
    wrap.appendChild(dead);
  }
  const queued = Array.isArray(state?.queued) ? state.queued : [];
  if (queued.length) {
    wrap.appendChild(el("div", {
      text: `${tr("Queued steps")}: ${queued.length}`,
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:6px`,
    }));
  }
  // VISIBLE_CLIMB_FACE: the planned steps beyond Loop position, with titles —
  // the ranked plan was always computed; now it is painted. Advisory map.
  let pathRows = [];
  try {
    pathRows = buildPathAhead(nextActionPlan.get?.()?.actions, { skipTop: true });
  } catch {
    pathRows = [];
  }
  if (pathRows.length) {
    const pathWrap = el("div", { style: "margin-top:6px" });
    pathWrap.setAttribute("data-loop-path-ahead", "1");
    pathWrap.appendChild(el("div", {
      text: tr(PATH_AHEAD_HEAD),
      style: `font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;${_MUTED}`,
    }));
    pathRows.forEach((row, i) => {
      const rowEl = el("div", {
        text: `${i + 1}. ${row.title} — ${tr(row.gate)}`,
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:2px`,
      });
      rowEl.setAttribute("data-loop-path-step", String(i + 1));
      pathWrap.appendChild(rowEl);
    });
    pathWrap.appendChild(el("div", {
      text: tr(PATH_AHEAD_FENCE),
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:2px;opacity:.75`,
    }));
    wrap.appendChild(pathWrap);
  }
  if (state?.note) {
    wrap.appendChild(el("div", { text: state.note, style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:6px` }));
  }
  return wrap;
}

/**
 * Pathway targets from parts-bank / RCD posture — runtime names the hard
 * variance problem; these buttons make the next operator move one click.
 * @param {object|null} ctx  `loop_context` tool output
 * @param {{ hasAssemblyCatalogue?: boolean, bidOpened?: boolean, streams?: object|null }} [opts]
 * @returns {{ label: string, payload: object, why: string, scroll?: string }[]}
 */
export function pathwayHintsFromContext(ctx, opts = {}) {
  const pb = ctx?.parts_bank || {};
  const rcd = ctx?.rcd || {};
  const partTypes = Number(pb.part_types || 0);
  const linked = Number(pb.parts_linked || 0);
  const step = Number(pb.parts_with_step_model || 0);
  const hasAsm = Boolean(opts.hasAssemblyCatalogue);
  const streams =
    opts.streams !== undefined
      ? opts.streams
      : streamsFromLoopContext(ctx);
  const hints = [];
  if (partTypes === 0) {
    hints.push(
      ...emptyInputsPathwayHints({
        bidOpened: Boolean(opts.bidOpened),
        streams,
      }),
    );
  } else if (linked < partTypes) {
    hints.push({
      label: "Open Vendor Links →",
      payload: { id: "vendor_links" },
      why: "Some parts still need vendor→part links so strategies ground in the bank.",
      detail: `${linked}/${partTypes}`,
    });
  }
  if (partTypes > 0 && step === 0) {
    hints.push({
      label: "Open Reuse galaxy →",
      payload: { id: "reuse_galaxy" },
      why: "Parts exist but no STEP models yet — reuse / geometry still thin.",
    });
  }
  // Only offer Promote when the assembly catalogue URL is actually wired —
  // otherwise the card has no Promote button and the hint is a dead end.
  if (partTypes > 0 && hasAsm) {
    hints.push({
      label: "Promote kits →",
      payload: { id: "loop_monitor" },
      why: "Promote Formless CAD construction paths from the assembly catalogue (card below). Optional: sketch paths in Pascal — AEP AI still owns promote.",
      scroll: "component_mapping",
    });
  } else if (partTypes > 0 && !hasAsm) {
    hints.push({
      label: processNextPointer("loop_monitor", "failed").button,
      payload: { id: processNextPointer("loop_monitor", "failed").panelId },
      why: "Parts exist but this publish has no assembly catalogue — re-publish so Promote kits can run.",
    });
  }
  if (!rcd.approved && !rcd.present && partTypes > 0) {
    hints.push({
      label: "Open RCD →",
      payload: { id: "rcd" },
      why: "Parts bank is ahead of RCD — publish / refresh RCD so the loop can rank next steps.",
    });
  }
  return hints.slice(0, 3);
}

function _renderGrounding(ctx) {
  const line = String(ctx?.grounding_line || "").trim();
  if (!line) return null;
  const pb = ctx?.parts_bank || {};
  const card = el("div", {
    style: `${_CARD};border-left:3px solid #4a7ab5`,
  });
  card.appendChild(el("div", {
    text: tr("Parts bank & RCD"),
    style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:4px;opacity:0.75;text-transform:uppercase;letter-spacing:0.04em",
  }));
  card.appendChild(el("div", { text: line, style: "font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45" }));
  if (Number(pb.part_types || 0) > 0) {
    card.appendChild(el("div", {
      text: `${tr("Parts")}: ${pb.part_types} · ${tr("Linked")}: ${pb.parts_linked ?? "—"} · ${tr("STEP")}: ${pb.parts_with_step_model ?? "—"} · ${tr("Priced")}: ${pb.parts_priced_declared ?? "—"}`,
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-top:6px`,
    }));
  }
  return card;
}

function _renderPathwayHints(hints, scrollTarget) {
  if (!hints.length) return null;
  const wrap = el("div", { style: _CARD });
  wrap.appendChild(el("div", {
    text: tr("Make strategies easy — start here"),
    style: "font-size:var(--lux-fs-xs, 0.8rem);font-weight:600;margin-bottom:8px",
  }));
  for (const h of hints) {
    const row = el("div", { style: "margin-bottom:8px" });
    const whyText = h.detail ? `${h.detail} — ${tr(h.why)}` : tr(h.why);
    row.appendChild(el("div", {
      text: whyText,
      style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:2px`,
    }));
    const btn = pathwayButton(h.label, h.payload);
    if (h.scroll === "component_mapping" && scrollTarget) {
      btn.addEventListener("click", () => {
        scrollIntoViewRespectingMotion(scrollTarget, { block: "nearest" });
      });
    }
    row.appendChild(btn);
    wrap.appendChild(row);
  }
  return wrap;
}

async function _fetchLoopContext(prefix) {
  try {
    const r = await _gw("/v1/runtime/tools/call", {
      method: "POST",
      body: JSON.stringify({ tool: "loop_context", args: { key_prefix: prefix } }),
    });
    if (!r || r.status === 404 || !r.ok) return null;
    const body = await r.json();
    if (!body || body.status !== "ok") return null;
    return body.output || null;
  } catch {
    return null;
  }
}

/**
 * Mount the Loop Monitor as a drawer panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement} [opts.toggleBtn]
 * @param {() => string} [opts.getActivePrefix]
 * @returns {{ open(): void, refresh(): Promise<void> }}
 */
export function mountLoopMonitorPanel(opts) {
  const { panelEl, toggleBtn, getActivePrefix, getAssemblyCatalogueUrl } = opts || {};
  if (!panelEl) return { open() {}, refresh: async () => {} };
  panelEl.innerHTML = "";

  const header = el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:10px" }, [
    el("h4", { text: tr("Loop Monitor"), style: "margin:0;font-size:var(--lux-fs-md, 1rem);font-weight:600" }),
  ]);
  const refreshBtn = el("button", {
    text: tr("Refresh"),
    style: "background:#2a2d35;border:1px solid #3a3d45;color:#e8e8e8;padding:4px 10px;border-radius:4px;cursor:pointer;font-size:var(--lux-fs-xs, 0.8rem)",
  });
  refreshBtn.type = "button";
  header.appendChild(refreshBtn);
  panelEl.appendChild(header);

  const monitorsLine = el("div", {
    text: tr(THREE_MONITORS_FACE),
    style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin:4px 0 10px`,
  });
  monitorsLine.dataset.threeMonitors = "1";
  panelEl.appendChild(monitorsLine);
  let familyOwed = false;
  try {
    familyOwed = onmFamilyOwed({ sosLadder: dfmaState.get()?.sosLadder });
  } catch {
    /* store optional */
  }
  mountPatternClimbStrip(panelEl, { current: "loop_monitor", familyOwed });

  const statusEl = el("div", { style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:8px` });
  const bodyEl = el("div");
  const spatialHost = el("div", { style: "margin:8px 0" });
  const mappingHost = el("div");
  panelEl.appendChild(statusEl);
  panelEl.appendChild(bodyEl);
  panelEl.appendChild(spatialHost);
  panelEl.appendChild(mappingHost);

  const mappingCard = mountComponentMappingCard(mappingHost, {
    getActivePrefix,
    getAssemblyCatalogueUrl,
  });

  async function refreshCatch(pfx) {
    return refreshCatchJoinOn(statusEl.parentElement || panelEl, pfx, {
      id: "luxon-loop-monitor-catch-join",
      role: "loop-monitor-catch-join",
    });
  }

  async function refresh() {
    if (typeof window !== "undefined" && window.__ph) return;
    bodyEl.innerHTML = "";
    const prefix = resolveBidApiPrefix(getActivePrefix);
    const hasAsm = Boolean(String(getAssemblyCatalogueUrl?.() || "").trim());
    if (!prefix) {
      const empty = el("div", {
        text: tr(
          "Pattern is Understand's next goal — not a lock. Load a published bid (Versions → Open); listing a bid is not enough for loop health.",
        ),
        style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:10px`,
      });
      empty.appendChild(
        el("div", {
          text: tr(processNextPointer("loop_monitor", "absent").message),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin:8px 0 6px;line-height:1.4`,
        }),
      );
      empty.appendChild(
        pathwayButton(processNextPointer("loop_monitor", "absent").button, { id: processNextPointer("loop_monitor", "absent").panelId }, {
          primary: true,
        }),
      );
      empty.appendChild(pathwayButton("Open STEP library →", { id: "components" }));
      bodyEl.appendChild(empty);
      bodyEl.appendChild(_renderLoopFlow());
      renderFormlessSpatialAid(spatialHost, { compact: true });
      void mappingCard.refresh?.();
      await refreshCatch("");
      return;
    }
    statusEl.textContent = tr("Loading loop state…");
    try {
      const [r, loopCtx] = await Promise.all([
        _gw("/v1/runtime/next-step", {
          method: "POST",
          body: JSON.stringify({ key_prefix: prefix }),
        }),
        _fetchLoopContext(prefix),
      ]);
      statusEl.textContent = "";
      if (emptyFabricationInputs(loopCtx)) {
        const honesty = el("div", {
          text: tr(emptyInputsHonestyLine(loopCtx)),
          style: `font-size:var(--lux-fs-xs, 0.8rem);line-height:1.45;margin-bottom:10px;padding:8px 10px;border-radius:6px;border-left:3px solid #4a7ab5;background:rgba(0,0,0,0.18)`,
        });
        honesty.dataset.emptyInputsHonesty = "1";
        bodyEl.appendChild(honesty);
      }
      const grounding = _renderGrounding(loopCtx);
      if (grounding) bodyEl.appendChild(grounding);
      const hints = pathwayHintsFromContext(loopCtx, {
        hasAssemblyCatalogue: hasAsm,
        bidOpened: bidIsOpened(bidContext.get?.() || null),
        streams: resolveFffStreamsForPaint({
          productionStreams: readFffWipStreams()?.streams,
          loopContext: loopCtx,
        }),
      });
      const hintCard = _renderPathwayHints(hints, mappingHost);
      if (hintCard) bodyEl.appendChild(hintCard);
      if (r.status === 404) {
        const off = el("div", {
          text: tr("The runtime loop is turned off for this site. Ask your admin to turn it on."),
          style: `font-size:var(--lux-fs-xs, 0.8rem);${_MUTED};margin-bottom:10px`,
        });
        bodyEl.appendChild(off);
        // Flag-off is an ops decision, not an auth problem — point at Help,
        // not sign-in (signing in cannot flip OPENCLAW_RUNTIME_RECURSION_ENABLED).
        bodyEl.appendChild(pathwayButton(tr("Open Help →"), { id: "help" }, { primary: true }));
      } else if (!r.ok) {
        throw new Error(`HTTP ${r.status}`);
      } else {
        const state = await r.json();
        bodyEl.appendChild(_renderObjective(state));
        let clientTop = null;
        try {
          clientTop = nextActionPlan.get?.()?.top || null;
        } catch {
          clientTop = null;
        }
        bodyEl.appendChild(_renderNextStep(state, clientTop));
      }
    } catch (e) {
      statusEl.textContent = "";
      const msg = String(e?.message || e);
      if (/gateway not configured/i.test(msg)) {
        notConnectedStatus(statusEl, tr("Gateway not configured — open Chat settings to connect."));
      } else {
        bodyEl.appendChild(el("div", {
          text: `${tr("Failed to load loop state:")} ${msg}`,
          style: "color:#f88;font-size:var(--lux-fs-xs, 0.8rem);padding:8px;background:#3a2020;border-radius:4px;margin-bottom:10px",
        }));
        bodyEl.appendChild(connectPathwayButton());
      }
    }
    bodyEl.appendChild(_renderLoopFlow());
    renderFormlessSpatialAid(spatialHost, { compact: true });
    void mappingCard.refresh?.();
    await refreshCatch(prefix);
    lastRefreshAt = Date.now();
    _paintFreshness();
  }

  let gather = null;
  let lastRefreshAt = 0;
  const GATHER_MS = 1000;

  function _paintFreshness() {
    if (!lastRefreshAt) return;
    if (statusEl.textContent && /Loading|Failed|Gateway/i.test(statusEl.textContent)) return;
    const at = new Date(lastRefreshAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    statusEl.textContent = tr("Read at {time} — re-reads when this bid moves").replace("{time}", at);
    statusEl.style.color = "#9aa0a6";
  }

  // EVENT_FACTORY F2: no 12 s poll. This bid's events (a ledger step, a decision, a climb, its counts,
  // or the stream's minute tick while it is not streaming) re-read it while open, gathered over a second.
  const cleanPrefix = (p) => String(p || "").trim().replace(/^\/+|\/+$/g, "");
  const unsubEvents = eventBus.subscribe(TOPICS.BID_EVENT, (event) => {
    if ((typeof window !== "undefined" && window.__ph) || !panelEl.classList.contains("visible") || gather != null) return;
    const prefix = cleanPrefix(resolveBidApiPrefix(getActivePrefix));
    if (!prefix || cleanPrefix(event?.prefix) !== prefix) return;
    gather = setTimeout(() => {
      gather = null;
      void refresh();
    }, GATHER_MS);
  });
  void startBidEventsLater();

  refreshBtn.addEventListener("click", () => void refresh());

  // Bid switch + Process extract while visible — the old 12s poll left
  // a field user on the previous bid / pre-Process score. Never invents scores.
  const unsubBid = subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh,
    also: ["ingest:row_added"],
  });

  const noteLoopVisit = () => {
    try {
      markLoopMonitorVisited(bidContext.get?.() || null);
    } catch {
      /* store optional */
    }
  };

  toggleBtn?.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      noteLoopVisit();
      void refresh();
    }
  });

  function open() {
    panelEl.classList.add("visible");
    noteLoopVisit();
    void refresh();
  }

  function dispose() {
    clearTimeout(gather);
    unsubEvents?.();
    try {
      unsubBid?.();
    } catch {
      /* unsubscribe is best-effort */
    }
  }

  return { open, refresh, dispose };
}
