/** The same stage selection on the project board and the operator's work list. */
import { tr } from "./i18n.js";
import { stageSay } from "./journey_record_read.js";

export const FILTER_STAGES = ["returning", "approving", "packing", "deciding", "stalled"];
export function stageJourneys(journeys, stage) {
  return (Array.isArray(journeys) ? journeys : []).filter((row) => row && (!stage || row.stage === stage))
    .sort((a, b) => String(a.stage_since || "9999").localeCompare(String(b.stage_since || "9999")));
}

export function stagePill(doc, stage, count, selected, onSelect) {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "panel-quick-btn";
  button.dataset.journeysStage = stage;
  button.setAttribute("aria-pressed", String(selected === stage));
  button.textContent = stage ? `${stageSay(stage)} ${count}` : tr("All stages");
  button.addEventListener("click", () => onSelect(stage));
  return button;
}

export function paintMyWorkStagePills(host, journeys, selected, onSelect) {
  const doc = host.ownerDocument;
  const counts = {};
  for (const row of journeys) counts[row.stage] = (counts[row.stage] || 0) + 1;
  const pills = doc.createElement("div");
  pills.dataset.myWorkStages = "";
  pills.appendChild(stagePill(doc, "", 0, selected, onSelect));
  for (const stage of FILTER_STAGES) {
    if (counts[stage]) pills.appendChild(stagePill(doc, stage, counts[stage], selected, onSelect));
  }
  host.appendChild(pills);
}
