import * as eventBus from "./event_bus.js";
import { tr } from "./i18n.js";
import { JOURNEY_DOOR_PANEL, openJourney } from "./journey_record_read.js";
import { pathwayButton } from "./pathway_button.js";

export function paintJourneyFixButtons(host, journeys, opts = {}) {
  if (!host || !Array.isArray(journeys)) return null;
  const doc = opts.document || host.ownerDocument || document;
  const bus = opts.bus || eventBus;
  host.replaceChildren();
  const groups = new Map();
  for (const j of journeys) {
    const code = j?.stage === "blocked" && j.fix?.code ? String(j.fix.code) : "";
    if (!code) continue;
    const prev = groups.get(code);
    if (prev) prev.count++;
    else groups.set(code, { fix: j.fix, first: j, count: 1 });
  }
  for (const [code, { fix, first, count }] of groups) {
    const panel = code === "runner_offline" || code === "authorization" ? "manufacturing" : JOURNEY_DOOR_PANEL[first?.door] || "versions";
    const row = doc.createElement("div");
    row.dataset.journeyFixRow = code;
    const span = doc.createElement("span");
    span.dataset.journeyFixSentence = code;
    span.textContent = `${tr(fix.sentence || "")} (${count})`;
    const btn = pathwayButton(fix.action || "Re-run", { id: panel }, {
      document: doc,
      onClick: () => (first?.prefix && first?.door ? openJourney(first, bus) : bus?.publish?.("request:open_panel", { id: panel, source: "journey" })),
    });
    btn.dataset.journeyFix = code;
    row.append(span, btn);
    host.append(row);
  }
  return host;
}
