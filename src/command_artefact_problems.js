/**
 * R-5 — Command problems + compute from R-1–R-3.
 * Same Shared problem board — not a twin dashboard, not Gantt, not PowerBI.
 * Absent stays named. Never invented counts.
 */

import { ingestEtlFromLoopContext } from "./loop_context_client.js";
import { tr } from "./i18n.js";

const SCHEDULE_COMMAND =
  "Schedule: Command names problems from the artefacts.";

export const DESIGN_INTENT_RCD = "Design Intent (RCD¹)";
export const ARTEFACT_OPEN_LINE =
  "Open richness owed — BOQ · " + DESIGN_INTENT_RCD + " · parts · as-of still named absent.";
export const ARTEFACT_DECIDE_LINE =
  "Decision method unread — From: · interpreter still owed.";
export const ARTEFACT_PACK_LINE =
  "Issue waits — Return pack not in the bound library.";
export const ARTEFACT_COMPUTE_LINE =
  "Command compute — Process until μ exists (same clock as Open).";

function _text(value) {
  return String(value == null ? "" : value).trim();
}

/**
 * @param {object} [input]
 * @returns {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]}
 */
export function commandArtefactProblems(input = {}) {
  const opened = Boolean(input.bidOpened);
  const ctx = input.loopContext && typeof input.loopContext === "object" ? input.loopContext : null;
  const ingest = ingestEtlFromLoopContext(ctx);
  /** @type {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]} */
  const rows = [];

  // Compute from the Open artefact: ETL without μ is not done (C-2 / R-1).
  if (ingest && !opened) {
    rows.push({
      id: "artefact:compute",
      priority: "p1",
      title: tr(ARTEFACT_COMPUTE_LINE),
      evidence: tr("Files were imported, but there is nothing to open yet. Run Process."),
      panelId: "versions",
    });
  }

  // R-1 — Open richness owed from the μ persist. ETL file count is not a look.
  const persist = Array.isArray(input.problems) ? input.problems : [];
  const openPersist = persist.find((row) => row && row.id === "artefact:open");
  const owed = Array.isArray(openPersist?.owed) ? openPersist.owed : [];
  const missing = [];
  for (const raw of owed) {
    const key = _text(raw).toLowerCase();
    if (key === "fff") missing.push(tr("Form · area path · Fix"));
    else if (key === "boq") missing.push(tr("BOQ"));
    else if (key === "rcd") missing.push(tr(DESIGN_INTENT_RCD));
    else if (key === "parts") missing.push(tr("parts"));
  }
  if (opened && missing.length) {
    const owedSet = new Set(owed.map((raw) => _text(raw).toLowerCase()));
    const panelId = owedSet.has("rcd")
      ? "rcd"
      : owedSet.has("parts")
        ? "components"
        : owedSet.has("boq")
          ? "data"
          : "loop_monitor";
    rows.push({
      id: "artefact:open",
      priority: "p1",
      title: tr(ARTEFACT_OPEN_LINE),
      evidence: missing.map((name) => `${name} absent`).join(" · "),
      panelId,
    });
  }

  // R-2 — Decision rows that do not carry From: · interpreter.
  const register = input.decisions && typeof input.decisions === "object" ? input.decisions : null;
  const items = register && Array.isArray(register.decisions) ? register.decisions : [];
  const unread = items.filter((row) => {
    if (!row || row.open === false) return false;
    if (_text(row.surface) !== "decision_space") return false;
    const sum = _text(row.summary).toLowerCase();
    return !sum.includes("from:") && !sum.includes("interpreter") && !sum.includes("rule:");
  });
  if (unread.length) {
    rows.push({
      id: "artefact:decide",
      priority: "p1",
      title: tr(ARTEFACT_DECIDE_LINE),
      evidence: `${unread.length} ${tr("open Decision Space row(s) without From: · interpreter.")}`,
      panelId: "decision_space",
    });
  }

  // R-3 — Issue is the pack. Drafts without approved bytes are not a pack.
  const dels = input.deliverables && typeof input.deliverables === "object" ? input.deliverables : null;
  if (opened && dels && dels.disabled !== true) {
    const list = Array.isArray(dels.deliverables) ? dels.deliverables : [];
    if (list.length) {
      const packed = list.filter((row) => {
        const st = _text(row?.approval?.status || row?.status).toLowerCase();
        return st === "approved" || st === "committed";
      });
      if (!packed.length) {
        rows.push({
          id: "artefact:pack",
          priority: "p1",
          title: tr(ARTEFACT_PACK_LINE),
          evidence: tr("Approved bytes are the pack. Issue is not a dashboard download."),
          panelId: "withdraw",
        });
      }
    }
  }

  if (rows.length) {
    for (const row of rows) {
      row.evidence = `${row.evidence} · ${tr(SCHEDULE_COMMAND)}`;
    }
  }
  return rows;
}

export default { commandArtefactProblems };
