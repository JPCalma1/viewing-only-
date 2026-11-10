/**
 * One operator-facing runtime completion.
 *
 * The planner ranks evidence; waitingOnViewModel arbitrates Process/SOS/gate/
 * idle safety. This projection preserves planner command identity when present
 * and supplies the same fallback pathway used by classic/spine waiting chips.
 */

import { waitingOnViewModel, sessionIsLive } from "./runtime_waiting_on.js";
import {
  contextualRouteForAction,
  contextualRouteForCommand,
  contextualStageForPanel,
} from "./contextual_nav_routes.js";
import { classifyRuntimeAction, shouldAutoSteer } from "./runtime_driver.js";
import { whatsNextActionLine } from "./runtime_plain_labels.js";

function severityForWaiting(waiting, top) {
  if (top?.severity) return top.severity;
  if (waiting.signal === "idle") return "ready";
  if (waiting.signal === "sos" || waiting.signal === "process") return "warn";
  return waiting.state === "waiting" ? "warn" : "info";
}

/**
 * @param {object} [input]
 * @returns {object|null}
 */
export function runtimeCompletion({
  plan = null,
  gate = null,
  objective = null,
  bidContext = null,
  reuseRatio = null,
  sosLadder = null,
  processWaiting = false,
  needsProcess = false,
  hasOpenable = false,
  hasSession = undefined,
  partTypes = null,
  stepLibraryVisited = undefined,
  platformCommandVisited = undefined,
  loopMonitorVisited = undefined,
} = {}) {
  const top = plan?.top && typeof plan.top === "object" ? plan.top : null;
  const live =
    hasSession === undefined
      ? sessionIsLive({
          bidContext,
          gate,
          reuseRatio,
          objective,
          hasOpenable,
          processWaiting,
          needsProcess,
        })
      : Boolean(hasSession);
  const waiting = waitingOnViewModel({
    gate,
    nextTop: top,
    objective,
    bidContext,
    reuseRatio,
    sosLadder,
    processWaiting,
    needsProcess,
    hasOpenable,
    hasSession: live,
    partTypes,
    stepLibraryVisited,
    platformCommandVisited,
    loopMonitorVisited,
  });
  if (waiting.state === "quiet") return null;

  const plannerOwnsCompletion =
    Boolean(top) &&
    waiting.signal !== "process" &&
    waiting.signal !== "needs_process" &&
    waiting.signal !== "open_published" &&
    waiting.signal !== "step_library" &&
    waiting.signal !== "parts_empty" &&
    waiting.signal !== "loop_monitor" &&
    waiting.signal !== "platform_command" &&
    waiting.signal !== "fff_wip" &&
    waiting.signal !== "climb_focus" &&
    waiting.signal !== "pattern_climb" &&
    waiting.signal !== "onm_climb" &&
    waiting.signal !== "mint_pending" &&
    waiting.signal !== "formations_ask" &&
    waiting.signal !== "sos";
  const command = plannerOwnsCompletion ? top?.command || null : null;
  const commandRoute = contextualRouteForCommand(command);
  const actionRoute = plannerOwnsCompletion ? contextualRouteForAction(top) : null;
  const panelId =
    String(waiting.pathway?.id || "").trim() ||
    commandRoute?.panelId ||
    actionRoute?.panelId ||
    "";
  const stage =
    (plannerOwnsCompletion ? top?.stage : null) ||
    commandRoute?.stage ||
    actionRoute?.stage ||
    contextualStageForPanel(panelId);

  const signal = waiting.signal || waiting.state;
  const base = {
    id:
      (plannerOwnsCompletion ? top?.id : null) ||
      `runtime:${signal}`,
    command,
    stage,
    panelId,
    severity: severityForWaiting(waiting, top),
    title: whatsNextActionLine(waiting) || waiting.shortLine || waiting.label,
    detail: waiting.detail || waiting.shortLine || "",
    signal,
    waiting,
  };
  const actionClass = classifyRuntimeAction(base);
  return {
    ...base,
    actionClass,
    autoSteer: shouldAutoSteer({ ...base, actionClass }),
  };
}
