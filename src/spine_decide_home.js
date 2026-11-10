/**
 * Phase 40 §2.2 (D8): Decision Space is the Decide tab's home. The spine
 * re-hosts `#decision_space_panel` into the Decide pane (restore-on-dispose
 * is spine_shell's `legacyPanels` path) and mounts it on the first Decide
 * view, not at boot. Vendor Links stays a Menu panel with its pathway buttons.
 */
import { activeStage } from "./state/stores.js";

export const DECIDE_HOME_PANEL_ID = "decision_space";

/** The nodes the Decide pane hosts, in order. */
export function decideHomeNodes(doc = document) {
  const node = doc?.getElementById?.(`${DECIDE_HOME_PANEL_ID}_panel`);
  return node ? [node] : [];
}

/**
 * Mount + load Decision Space once, the first time Decide is the active stage.
 * @param {{ openPanel?: (id: string) => unknown }} drawer
 * @param {{ subscribe: (fn: (v: string) => void) => () => void }} [stage]
 * @returns {() => void} dispose
 */
export function armDecideHome(drawer, stage = activeStage) {
  let done = false;
  let stop = null;
  const onStage = (value) => {
    if (done || value !== "decide") return;
    done = true;
    try {
      void drawer?.openPanel?.(DECIDE_HOME_PANEL_ID);
    } catch {
      /* the pane keeps its Menu door */
    }
    stop?.();
  };
  stop = stage?.subscribe?.(onStage) || null;
  if (done) stop?.();
  return () => stop?.();
}
