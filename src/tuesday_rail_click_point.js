// The rail button itself points at the real control (FE-002 retest, 2026-10-12).
//
// A rail click opened Versions — already open — and dropped a box at the top; the pointing lived
// on that box's own Next button, which the person never reached. Now the rail click does it. The
// panel can still be mounting when the click lands, so keep looking for a short while and only
// write "there is no button" on the last look.

import { pointAtNextControl } from "./tuesday_rail_point.js";

const WHERE = {
  pull: ["versions_panel", "tuesday-arrive-pull-result"],
  process: ["versions_panel", "tuesday-arrive-process-result"],
  open: ["versions_panel", "tuesday-arrive-open-result"],
  return: ["withdraw_panel", "tuesday-arrive-return-result"],
};

export function pointFromRail(doc, step, { tries = 10, delayMs = 300, later = setTimeout } = {}) {
  const where = WHERE[step?.id];
  if (!doc || !where) return;
  let looked = 0;
  const attempt = () => {
    looked += 1;
    const last = looked >= tries;
    const panel = doc.getElementById(where[0]);
    const result = panel?.querySelector(`[data-role='${where[1]}']`);
    if (panel && result) {
      const out = pointAtNextControl(step.id, { panel, result, step, quiet: !last });
      if (out !== "missing") {
        settle(panel, result);
        return;
      }
    }
    if (!last) later(attempt, delayMs);
  };
  // Pressing the rail also asks Versions to reload, which rebuilds its action bar and replaces the
  // button just highlighted. Look again once that has settled and re-point if the highlight is gone.
  const settle = (panel, result) => {
    for (const wait of [700, 1800]) {
      later(() => {
        if (!panel.isConnected || panel.querySelector("[data-luxon-highlight]:not([data-role$='-next'])")) return;
        pointAtNextControl(step.id, { panel, result, step, quiet: true });
      }, wait);
    }
  };
  attempt();
}
