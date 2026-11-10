/**
 * Soft per-stage readiness — warn + pathway, never hard-block a stage.
 * Always surfaces a next-path (warn or ready) so Bring in → Issue stay visible.
 * Keeps spine_shell under the file-budget freeze.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import {
  DAY_ONE_LOOP_VISITED,
  DAY_ONE_ONM_VISITED,
  DAY_ONE_PLATFORM_VISITED,
  DAY_ONE_STEP_VISITED,
  hasDayOneLoopMonitorEvidence,
  hasDayOneOnmEvidence,
  hasDayOnePartsEvidence,
  hasDayOnePlatformEvidence,
  onmFamilyOwed,
} from "./day_one_parts_evidence.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { dfmaState as _dfmaState, bidOpenableKnown as _bidOpenableKnown } from "./state/stores.js";
import * as eventBus from "./event_bus.js";
import { FFF_WIP_DO_THIS_LABEL, readFffWipStreams } from "./platform_fff_wip.js";
import { climbPrimaryPathwayId } from "./opened_climb_pathways.js";
import { stageAreaJobLine } from "./spine_stage_areas.js";
import { formationsIdentified } from "./formed_formless.js";
import { TOPICS } from "./event_topics.js";
import { paintStageTabHolds, stageHold } from "./spine_stage_hold.js";

function liveStreams(ctx = {}) {
  if (ctx.streams !== undefined) return ctx.streams;
  try {
    return readFffWipStreams()?.streams ?? null;
  } catch {
    return null;
  }
}

function formationsIdentifiedNext(ctx) {
  if (!formationsIdentified(liveStreams(ctx))) return null;
  return {
    tone: "ready",
    message:
      "Suggested next: Loop Monitor → Pattern. ONM stays silent unless a family is owed. Next stage is a guide — do not restart at Platform Command.",
    pathways: [
      { id: "loop_monitor", label: "Continue climb — Loop Monitor →" },
    ],
  };
}

/**
 * @param {string} stage
 * @param {{
 *   progress?: Record<string,string>|null,
 *   bidContext?: object|null,
 *   hasOpenable?: boolean,
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   reuseRatio?: number|null,
 *   partTypes?: number|null,
 *   stepLibraryVisited?: boolean,
 *   platformCommandVisited?: boolean,
 *   loopMonitorVisited?: boolean,
 *   onmVisited?: boolean,
 *   sosLadder?: object|null,
 * }} [ctx]
 * @returns {{ tone: "idle"|"warn"|"ready", message: string, pathways: Array<{id:string,label:string}> }|null}
 */
export function stageReadiness(stage, ctx = {}) {
  const model = computeStageReadiness(stage, ctx);
  if (!model) return null;
  return { ...model, jobLine: stageAreaJobLine(stage) };
}

function computeStageReadiness(stage, ctx = {}) {
  const s = String(stage || "").trim();
  const opened = bidIsOpened(ctx.bidContext);
  // Yellow What's next owns the cold click. A picked bid with no version open
  // names its hold on Understand / Decide / Issue (spine_stage_hold.js).
  if (!opened) return stageHold(s, ctx);
  const processWaiting = Boolean(ctx.processWaiting);
  let sosLadder = ctx.sosLadder;
  if (sosLadder == null) {
    try {
      sosLadder = _dfmaState.get?.()?.sosLadder || null;
    } catch {
      sosLadder = null;
    }
  }
  const patternGreen = isSosPatternGreen(sosLadder);
  const partsEvidence = hasDayOnePartsEvidence({
    bidContext: ctx.bidContext,
    reuseRatio: ctx.reuseRatio,
    partTypes: ctx.partTypes,
  });
  const platformEvidence = hasDayOnePlatformEvidence({
    bidContext: ctx.bidContext,
    streams: ctx.streams,
    fffWipCleared: ctx.fffWipCleared,
    patternGreen,
    sosLadder,
  });
  const loopEvidence = hasDayOneLoopMonitorEvidence({
    bidContext: ctx.bidContext,
    patternGreen,
    sosLadder,
  });
  const onmEvidence = hasDayOneOnmEvidence({
    bidContext: ctx.bidContext,
    sosLadder,
    compoundStepStatus: ctx.compoundStepStatus,
    onmCleared: ctx.onmCleared,
  });
  const familyOwed = onmFamilyOwed({
    sosLadder,
    compoundStepStatus: ctx.compoundStepStatus,
  });
  const onmSatisfied = onmEvidence || (patternGreen && !familyOwed);

  if (s === "bring_in") {
    if (processWaiting) {
      return {
        tone: "warn",
        message: "Process is publishing — wait for Open on the snapshot in Versions.",
        pathways: [{ id: "versions", label: "Open Versions →" }],
      };
    }
    if (opened) {
      if (partsEvidence && platformEvidence && loopEvidence && patternGreen) {
        return {
          tone: "ready",
          message:
            onmSatisfied
              ? "Suggested next: Withdraw (Create draft / Ready for Approve). ONM stays silent unless a family is owed."
              : "Suggested next: Family (only if owed) — Bind once. Skip if parts are one-offs.",
          pathways: onmSatisfied
            ? [
                { id: "withdraw", label: "Open Withdraw →" },
                { id: "loop_monitor", label: "Open Loop Monitor →" },
              ]
            : [
                { id: "onm", label: "Family (only if owed) — ONM →" },
                { id: "loop_monitor", label: "Open Loop Monitor →" },
              ],
        };
      }
      if (partsEvidence && platformEvidence && loopEvidence) {
        return {
          tone: "ready",
          message:
            "Suggested next: Finish Pattern in Loop Monitor. ONM stays silent unless a family is owed.",
          pathways: [
            { id: "loop_monitor", label: "Finish Pattern — Loop Monitor →" },
            { id: "rcd", label: "Open RCD →" },
          ],
        };
      }
      if (partsEvidence && platformEvidence) {
        return {
          tone: "ready",
          message:
            "Suggested next: Loop Monitor → Pattern (do not restart at Platform Command). ONM stays silent unless a family is owed.",
          pathways: [
            { id: "loop_monitor", label: "Continue climb — Loop Monitor →" },
          ],
        };
      }
      if (partsEvidence) {
        return {
          tone: "ready",
          message:
            "Suggested next: Platform Command — FFF WIP is the real climb (Form · Formless · Fix inchoateness). Do not restart at STEP.",
          pathways: [
            { id: "manufacturing", label: FFF_WIP_DO_THIS_LABEL },
            { id: "loop_monitor", label: "Continue climb — Loop Monitor →" },
          ],
        };
      }
      const promoted = formationsIdentifiedNext(ctx);
      if (promoted) return promoted;
      return {
        tone: "ready",
        message:
          "still Feed — mint types in STEP library (a .stp preview is not part_types). Promote can unlock Formations while Feed mint continues.",
        pathways: [{ id: "components", label: "STEP library →" }],
      };
    }
    return {
      tone: "ready",
      message: "Start here: Live Bid Package → Request reprocess → Approve → Open published bid.",
      pathways: [
        { id: "bid_upload", label: "Live Bid Package →" },
        { id: "versions", label: "Open Versions →" },
      ],
    };
  }

  if (s === "understand") {
    if (partsEvidence && platformEvidence && loopEvidence && patternGreen) {
      if (familyOwed && !onmEvidence) {
        return {
          tone: "ready",
          message:
            "Suggested next: Family (only if owed) — Bind once. Next stage is a guide — do not restart at Platform Command.",
          pathways: [{ id: "onm", label: "Family (only if owed) — ONM →" }],
        };
      }
      return {
        tone: "ready",
        message:
          "Suggested next: Withdraw (Create draft / Ready for Approve). Stage tabs are a guide — not a lock.",
        pathways: [{ id: "withdraw", label: "Open Withdraw →" }],
      };
    }
    if (partsEvidence && platformEvidence && loopEvidence) {
      return {
        tone: "ready",
        message:
          "Suggested next: Finish Pattern in Loop Monitor. ONM stays silent unless a family is owed.",
        pathways: [
          { id: "loop_monitor", label: "Finish Pattern — Loop Monitor →" },
        ],
      };
    }
    if (partsEvidence && platformEvidence) {
      return {
        tone: "ready",
        message:
          "Suggested next: Loop Monitor → Pattern. ONM stays silent unless a family is owed. Next stage is a guide — do not restart at Platform Command.",
        pathways: [
          { id: "loop_monitor", label: "Continue climb — Loop Monitor →" },
        ],
      };
    }
    if (partsEvidence) {
      return {
        tone: "ready",
        message:
          "Suggested next: Platform Command — FFF WIP is the real climb. Next stage is a guide — do not restart at STEP.",
        pathways: [{ id: "manufacturing", label: FFF_WIP_DO_THIS_LABEL }],
      };
    }
    const promoted = formationsIdentifiedNext(ctx);
    if (promoted) return promoted;
    return {
      tone: "ready",
      message:
        "still Feed — mint types in STEP library (a .stp preview is not part_types). Promote can unlock Formations while Feed mint continues.",
      pathways: [{ id: "components", label: "STEP library →" }],
    };
  }

  if (s === "decide") {
    if (!partsEvidence) {
      const promoted = formationsIdentifiedNext(ctx);
      if (promoted) return promoted;
      return {
        tone: "ready",
        message:
          "Suggested next: STEP library — mint types before Vendor Links / Accept.",
        pathways: [{ id: "components", label: "STEP library →" }],
      };
    }
    if (onmSatisfied) {
      return {
        tone: "ready",
        message:
          "Suggested next: Approve in Withdraw. Stage tabs are a guide — not a lock.",
        pathways: [{ id: "withdraw", label: "Open Withdraw →" }],
      };
    }
    return {
      tone: "ready",
      message:
        "Suggested next: Decision Space — Accept / Reject what holds this bid. Vendor Links after types. Leftover Governance is Chat-only.",
      pathways: [{ id: "vendor_links", label: "Open Vendor Links →" }],
    };
  }

  if (s === "issue") {
    if (!partsEvidence) {
      const promoted = formationsIdentifiedNext(ctx);
      if (promoted) return promoted;
      return {
        tone: "ready",
        message:
          "still Feed — mint types in STEP library. Do not Create draft yet.",
        pathways: [{ id: "components", label: "STEP library →" }],
      };
    }
    if (onmSatisfied) {
      return {
        tone: "ready",
        message:
          "Suggested next: Create draft in Withdraw → Approve. Empty Deliverables mean create a fabrication pack first — not a broken UI.",
        pathways: [{ id: "withdraw", label: "Create draft / Approve →" }],
      };
    }
    return {
      tone: "ready",
      message:
        "Suggested next: Platform Command — FFF WIP face (Form · Formless · Fix). Empty panels mean no publish yet — not a broken UI.",
      pathways: [{ id: "manufacturing", label: FFF_WIP_DO_THIS_LABEL }],
    };
  }

  return null;
}

const READINESS_CSS = `
  .spine-stage-readiness {
    margin: 0 0 10px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid #3a4250;
    background: rgba(30, 36, 48, 0.92);
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1.45;
    color: #c8d0da;
  }
  .spine-stage-readiness--warn {
    border-color: #5a4524;
    background: rgba(90, 69, 36, 0.22);
    color: #f0e0c0;
  }
  .spine-stage-readiness--ready {
    border-color: #2f6b3a;
    background: rgba(47, 107, 58, 0.14);
  }
  .spine-stage-readiness-msg { margin: 0 0 4px; }
  .spine-stage-readiness-job {
    margin: 0 0 6px;
    font-size: var(--lux-fs-xs, 0.8rem);
    line-height: 1.4;
    color: #9aa1ad;
  }
  .spine-stage-readiness[data-stage="bring_in"] { border-left: 3px solid var(--lux-stage-feed, #3fb6b6); }
  .spine-stage-readiness[data-stage="understand"] { border-left: 3px solid var(--lux-stage-formations, #4a90e2); }
  .spine-stage-readiness[data-stage="decide"] { border-left: 3px solid var(--lux-stage-decide, #a06cd5); }
  .spine-stage-readiness[data-stage="issue"] { border-left: 3px solid var(--lux-stage-detail, #e0883a); }
`;

/**
 * @param {HTMLElement} host
 * @param {ReturnType<typeof stageReadiness>} model
 * @param {{ document?: Document, stage?: string }} [opts]
 */
export function renderStageReadiness(host, model, opts = {}) {
  if (!host) return;
  const doc = opts.document || host.ownerDocument || document;
  if (!model) {
    host.replaceChildren();
    host.hidden = true;
    return;
  }
  host.hidden = false;
  if (!doc.getElementById("spine-stage-readiness-styles")) {
    const style = doc.createElement("style");
    style.id = "spine-stage-readiness-styles";
    style.textContent = READINESS_CSS;
    doc.head?.appendChild(style);
  }
  host.className = `spine-stage-readiness spine-stage-readiness--${model.tone || "idle"}`;
  const stageId = String(opts.stage || "").trim();
  if (stageId) host.dataset.stage = stageId;
  else delete host.dataset.stage;
  host.replaceChildren();
  const message = String(model.message || "").trim();
  if (message) {
    const msg = doc.createElement("div");
    msg.className = "spine-stage-readiness-msg";
    msg.textContent = tr(message);
    host.appendChild(msg);
  }
  const job = String(model.jobLine || "").trim();
  if (job) {
    const jobEl = doc.createElement("div");
    jobEl.className = "spine-stage-readiness-job";
    jobEl.textContent = tr(job);
    host.appendChild(jobEl);
  }
  const primaryId = climbPrimaryPathwayId(model.pathways);
  for (const p of model.pathways || []) {
    host.appendChild(
      pathwayButton(tr(p.label), { id: p.id }, { primary: p.id === primaryId }),
    );
  }
}

/**
 * Keep four host nodes in sync with the active stage + live stores.
 * @param {object} opts
 * @returns {{ refresh: () => void, dispose: () => void }}
 */
export function mountStageReadinessHosts({
  hostsByStage,
  getActiveStage,
  getCtx,
  openableKnownStore = _bidOpenableKnown,
  document: doc = typeof document !== "undefined" ? document : null,
} = {}) {
  if (!hostsByStage || typeof getActiveStage !== "function" || typeof getCtx !== "function") {
    return { refresh: () => {}, dispose: () => {} };
  }
  function refresh() {
    const active = String(getActiveStage() || "");
    const ctx = { ...(getCtx() || {}) };
    // Has the bid's Versions list answered? (stage hold: unknown ≠ none).
    if (ctx.openableKnown === undefined) {
      ctx.openableKnown = Boolean(openableKnownStore?.get?.());
    }
    paintStageTabHolds(doc, ctx);
    // Ops-after-open already owns the Bring-in next-path tip — hide the
    // duplicate readiness strip so laptop columns don't stack twin CTAs.
    let opsOwnsBringIn = false;
    try {
      const ops = doc?.getElementById?.("ops_after_open_banner");
      opsOwnsBringIn = Boolean(
        ops && ops.style.display !== "none" && ops.childNodes.length,
      );
    } catch {
      opsOwnsBringIn = false;
    }
    for (const [stage, host] of Object.entries(hostsByStage)) {
      if (!host) continue;
      if (stage !== active) {
        host.hidden = true;
        continue;
      }
      if (stage === "bring_in" && opsOwnsBringIn) {
        host.hidden = true;
        host.replaceChildren();
        continue;
      }
      renderStageReadiness(host, stageReadiness(stage, ctx), { document: doc, stage });
    }
  }
  const visitUnsubs = [];
  // The probe settling without changing hasOpenable must still repaint.
  if (typeof openableKnownStore?.listen === "function") {
    visitUnsubs.push(openableKnownStore.listen(() => refresh()));
  }
  try {
    visitUnsubs.push(eventBus.subscribe(DAY_ONE_STEP_VISITED, () => refresh()));
    visitUnsubs.push(
      eventBus.subscribe(DAY_ONE_PLATFORM_VISITED, () => refresh()),
    );
    visitUnsubs.push(eventBus.subscribe(DAY_ONE_LOOP_VISITED, () => refresh()));
    visitUnsubs.push(eventBus.subscribe(DAY_ONE_ONM_VISITED, () => refresh()));
    visitUnsubs.push(
      eventBus.subscribe(TOPICS.REQUEST_OPEN_PANEL, (payload) => {
        if (String(payload?.reason || "") === "formless_promoted") refresh();
      }),
    );
  } catch {
    /* optional */
  }
  return {
    refresh,
    dispose: () => {
      for (const u of visitUnsubs) {
        try {
          u?.();
        } catch {
          /* ignore */
        }
      }
    },
  };
}
