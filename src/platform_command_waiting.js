/**
 * Platform Command waiting-chip projection — same GPS as What's next.
 */

import {
  bidContext,
  dfmaState,
  dfmaGate,
  nextActionPlan,
  processWaiting,
  bidNeedsProcess,
  bidHasOpenable,
  partsBankPartTypes,
  reuseRatio,
  runtimeObjective,
} from "./state/stores.js";
import { waitingOnViewModel } from "./runtime_waiting_on.js";
import { bidIsOpened } from "./open_stamps.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { readStepLibraryVisited } from "./day_one_parts_evidence.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";
import { getOpenManifest } from "./open_manifest_bridge.js";

/**
 * @param {{ deliverablesAwaiting?: number, sosLadder?: object|null }} [input]
 */
export function waitingFromCommandStores({
  deliverablesAwaiting = 0,
  sosLadder = undefined,
} = {}) {
  try {
    const rawBid = bidContext.get?.() || null;
    const stepVisited = readStepLibraryVisited(rawBid);
    // A stamp-less context still reads as opened when openSnapshot says so (a pinned review,
    // PHASE_40 §4): snapshotAlreadyOpen reads state/open_snapshot.js; bidIsOpened stays the pure stamp check.
    const bid =
      rawBid && !bidIsOpened(rawBid) && snapshotAlreadyOpen(rawBid)
        ? { ...rawBid, version: "opened" }
        : rawBid;
    const dfma = dfmaState.get?.() || null;
    const plan = nextActionPlan.get?.() || null;
    const top = plan?.top && typeof plan.top === "object" ? plan.top : null;
    const dfmaLadder = dfma && typeof dfma === "object" ? dfma.sosLadder : null;
    const liveParts = partsBankPartTypes.get?.() ?? null;
    return waitingOnViewModel({
      gate: dfmaGate.get?.() || null,
      nextTop: top,
      objective: runtimeObjective.get?.() || null,
      bidContext: bid,
      reuseRatio: reuseRatio.get?.() ?? null,
      sosLadder: sosLadder || dfmaLadder,
      processWaiting: Boolean(processWaiting.get?.()),
      needsProcess: Boolean(bidNeedsProcess.get?.()),
      hasOpenable: Boolean(bidHasOpenable.get?.()),
      deliverablesAwaiting,
      streams: readFffWipStreams().streams,
      partTypes: stepVisited && !liveParts && !getOpenManifest() ? 1 : liveParts,
      stepLibraryVisited: stepVisited,
    });
  } catch {
    return null;
  }
}
