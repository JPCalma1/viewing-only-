/**
 * Stage hold — a bid is picked but no version is open.
 *
 * Understand / Decide / Issue read the snapshot opened in Versions. Before one
 * is open their panes had nothing to say, so the tabs read as dead (Phase 6
 * field walk: try-10000, testcheckplease). The stages stay unlocked — nothing
 * here enables work that needs a snapshot — but the pane names why it is
 * empty and carries the way through, and each held tab carries the same
 * reason as its title + aria-describedby.
 *
 * Bring in is never held: Versions + Live Bid Package live inline there.
 * A cold portal (no bid picked) stays quiet — yellow What's next owns it.
 *
 * "No published version" is only said once the bid's Versions list has
 * answered (`openableKnown`). Right after a bid switch — or for good when
 * /versions times out — the hold stays neutral and points at Versions, so a
 * bid that has versions is never sent to re-upload its package.
 */

import { tr } from "./i18n.js";
import { bidIsOpened } from "./open_stamps.js";

export const HELD_STAGES = Object.freeze(["understand", "decide", "issue"]);
export const STAGE_HOLD_REASON_ID = "spine-stage-hold-reason";

export const STAGE_HOLD_OPEN =
  "Open a version to continue — this stage reads the version you open in Versions.";
export const STAGE_HOLD_PROCESS =
  "Nothing to open yet — uploads only, nothing published. Request reprocess in Versions.";
export const STAGE_HOLD_WAITING =
  "Open a version to continue — Process is publishing this bid.";
export const STAGE_HOLD_NONE =
  "Nothing to open yet — this bid has no published version. Bring in a bid package and run Process.";

/**
 * @param {string} stage
 * @param {{ bidContext?: object|null, hasOpenable?: boolean, openableKnown?: boolean, needsProcess?: boolean, processWaiting?: boolean }} [ctx]
 * @returns {{ tone: "warn", message: string, pathways: Array<{id:string,label:string}> }|null}
 */
export function stageHold(stage, ctx = {}) {
  if (!HELD_STAGES.includes(String(stage || "").trim())) return null;
  const b = ctx.bidContext;
  if (!b || typeof b !== "object" || bidIsOpened(b)) return null;
  if (!String(b.bid || "").trim()) return null;
  const versions = { id: "versions", label: "Open Versions →" };
  if (ctx.processWaiting) {
    return { tone: "warn", message: STAGE_HOLD_WAITING, pathways: [versions] };
  }
  // Versions has not answered yet (switch in flight, or /versions timed out):
  // false here means "not known", not "none published".
  if (ctx.hasOpenable || ctx.openableKnown !== true) {
    return { tone: "warn", message: STAGE_HOLD_OPEN, pathways: [versions] };
  }
  if (ctx.needsProcess) {
    return {
      tone: "warn",
      message: STAGE_HOLD_PROCESS,
      pathways: [versions, { id: "bid_upload", label: "Live Bid Package →" }],
    };
  }
  return {
    tone: "warn",
    message: STAGE_HOLD_NONE,
    pathways: [{ id: "bid_upload", label: "Bring in bid package →" }, versions],
  };
}

/**
 * Put the hold reason on the stage tabs (title + aria-describedby), or take
 * it off. Runs after every nav render (the readiness refresh follows it), so
 * lit's own title binding never leaves a stale reason behind.
 * @param {Document|null} doc
 * @param {object} ctx  same ctx as {@link stageHold}
 */
export function paintStageTabHolds(doc, ctx = {}) {
  if (!doc?.querySelectorAll) return;
  const hold = stageHold("understand", ctx);
  const reason = hold ? tr(hold.message) : "";
  let reasonEl = doc.getElementById(STAGE_HOLD_REASON_ID);
  if (reason && !reasonEl) {
    reasonEl = doc.createElement("span");
    reasonEl.id = STAGE_HOLD_REASON_ID;
    reasonEl.hidden = true;
    (doc.querySelector(".spine-chrome") || doc.body)?.appendChild(reasonEl);
  }
  if (reasonEl) reasonEl.textContent = reason;
  for (const id of HELD_STAGES) {
    const tab = doc.querySelector(`.spine-tab[data-stage="${id}"]`);
    if (!tab) continue;
    if (reason) {
      // Keep the stage hint to restore on Open (lit may have repainted it).
      if (tab.getAttribute("title") !== reason) tab.dataset.stageHoldTitle = tab.getAttribute("title") || "";
      tab.setAttribute("data-stage-hold", "");
      tab.setAttribute("title", reason);
      tab.setAttribute("aria-describedby", STAGE_HOLD_REASON_ID);
    } else if (tab.hasAttribute("data-stage-hold")) {
      tab.setAttribute("title", tab.dataset.stageHoldTitle || "");
      tab.removeAttribute("data-stage-hold");
      delete tab.dataset.stageHoldTitle;
      tab.removeAttribute("aria-describedby");
    }
  }
}
