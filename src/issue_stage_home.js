/**
 * Issue stage home — entering spine Issue opens Platform Command by default.
 *
 * Strategy A: command centre is unburied without a Menu twin or sixth SOS rung.
 * If an Issue-group panel is already visible, leave it (operator already chose).
 */

import * as eventBus from "./event_bus.js";
import {
  activeStage as _activeStage,
  bidContext as _bidContext,
  partsBankPartTypes as _partsBankPartTypes,
} from "./state/stores.js";
import { normalizeStage } from "./spine_stage_nav.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { feedOwedAfterOpen } from "./stage_yellow.js";

export const ISSUE_HOME_PANEL = "manufacturing";

/** Issue Menu group panels (same ids as sos_menu_map Issue group). */
export const ISSUE_PANEL_IDS = Object.freeze([
  "manufacturing",
  "outputs",
  "procurement",
  "step_decisions",
  "withdraw",
]);

/**
 * @param {Document} [doc]
 * @returns {boolean}
 */
export function issuePanelAlreadyVisible(doc = document) {
  for (const id of ISSUE_PANEL_IDS) {
    const el = doc.getElementById?.(`${id}_panel`);
    if (
      el &&
      el.classList?.contains("visible") &&
      !el.classList?.contains("spine-rehosted") &&
      !el.closest?.(".spine-pane")
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Open Platform Command if no Issue panel is already open.
 * @param {{
 *   document?: Document,
 *   bus?: { publish?: Function },
 *   source?: string,
 *   force?: boolean,
 * }} [opts]
 * @returns {boolean} true when open was published
 */
export function openIssueStageHome(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return false;
  if (!opts.force && issuePanelAlreadyVisible(doc)) return false;
  if (!opts.force) {
    let opened = opts.bidOpened;
    if (opened == null) {
      try {
        opened = bidIsOpened(_bidContext.get?.());
      } catch {
        opened = false;
      }
    }
    let n = opts.partTypes;
    if (n === undefined) {
      try {
        n = _partsBankPartTypes.get?.();
      } catch {
        n = null;
      }
    }
    if (feedOwedAfterOpen({ bidOpened: opened, partTypes: n })) return false;
  }
  const bus = opts.bus || eventBus;
  try {
    bus.publish?.("request:open_panel", {
      id: ISSUE_HOME_PANEL,
      source: opts.source || "issue_stage_home",
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Subscribe to activeStage — on transition into issue, open Platform Command.
 * @param {{
 *   activeStage?: { get?: Function, subscribe?: Function },
 *   document?: Document,
 *   bus?: { publish?: Function },
 * }} [opts]
 * @returns {() => void} dispose
 */
export function bindIssueStageHome(opts = {}) {
  const stageStore = opts.activeStage || _activeStage;
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  const bus = opts.bus || eventBus;
  let last = "";
  try {
    last = normalizeStage(stageStore.get?.() || "");
  } catch {
    last = "";
  }

  const onStage = (raw) => {
    const next = normalizeStage(raw);
    const entered = next !== last;
    last = next;
    if (!entered || next !== "issue") return;
    openIssueStageHome({ document: doc, bus, source: "spine_issue_stage" });
  };

  if (typeof stageStore.subscribe === "function") {
    return stageStore.subscribe(onStage);
  }
  return () => {};
}
