/**
 * Each rail "?" names its own step inside Help.
 * Opening Help again without a new sentence looked like a dead press.
 */
import { tr } from "./i18n.js";

const STEP = {
  bind: "Paste folder (Bind) — no bid",
  pull: "Get drawings (Pull)",
  process: "Check rows (Process)",
  open: "Look at assembly (Open)",
  decide: "Accept or reject (Decide)",
  return: "Send pack back (Return)",
  versions_panel: "Published bids",
  bid_panel: "Bid Upload",
  decision_space_panel: "Decision Space",
  withdraw_panel: "Deliverables",
};

export function showHelpForStep(doc, stepId) {
  const host = doc?.getElementById?.("help_panel")?.querySelector?.("[data-role='help-q4']");
  if (!host) return false;
  const name = tr(STEP[stepId] || "Help");
  const line = `${tr("Help for this step")}: ${name}`;
  host.hidden = false;
  if (host.textContent !== line) host.textContent = line;
  host.tabIndex = -1;
  try {
    host.focus();
  } catch {
    /* the panel can be mid-mount */
  }
  return true;
}
