/**
 * Chat look-class: ingest doctor — OE names the deficiency + the same
 * scorecard pathway. Zero tokens. Chat looks; yellow drives.
 *
 * Reuses `gradeRun` + `pathwayForScorecardStage` (no twin brain).
 * Optional: honesty-strip / injected queue via classifyIngestQueue.
 * Optional one-liner: Process / Open from waitingOnViewModel.
 */

import { liveYellowSnap } from "./chat_live_state.js";
import { gradeRun, pathwayForScorecardStage, STATUS } from "./coach/scorecard.js";
import { tr, translateAnnouncement } from "./i18n.js";
import { lastIngestEtl } from "./loop_context_client.js";
import {
  classifyIngestQueue,
  summarizeIngestPreflight,
} from "./ingest_preflight.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { sessionIsLive, waitingOnViewModel } from "./runtime_waiting_on.js";

const INGEST_CORE = new Set(["signin", "connected", "pulled", "ingest"]);

function _normAsk(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Ingest-trouble asks (EN + Tagalog). Conservative: do not steal
 * what-now / how-to / bare "sharepoint".
 * @param {string} text
 * @returns {boolean}
 */
export function matchIngestDoctorAsk(text) {
  const t = _normAsk(text);
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bwhy\s+\d+\s*\/\s*\d+\b/.test(t)) return true;
  if (/\bingest fail/.test(t)) return true;
  if (/\bnext for (?:the )?ingest\b/.test(t)) return true;
  if (/\bwhy is ingest\b/.test(t)) return true;
  if (/\bsharepoint not connected\b/.test(t)) return true;
  if (/\bworkspace never connected\b/.test(t)) return true;
  if (/\bwalang pumasok\b/.test(t)) return true;
  if (/\bbakit hindi pumapasok\b/.test(t)) return true;
  if (/\bhindi(?: pa)? pumapasok ang (?:files?|sharepoint)\b/.test(t)) {
    return true;
  }
  if (/\bbakit bagsak ang checks?\b/.test(t)) return true;
  // "Bakit hindi ako maka-upload?" — the how-to keyword `upload` was
  // stealing this into a static recipe (field feedback 2026-08-27).
  if (/\b(?:hindi|di)(?: po)?(?: ako)? maka(?:pag)?-?upload\b/.test(t)) return true;
  if (/\bbakit (?:hindi|di)(?: ako)? maka(?:pag)?-?upload\b/.test(t)) return true;
  // Require "files" so material/brochure not-landed asks stay with the
  // material doctor ("brochures never landed" is a family question).
  if (/\bfiles? (?:not |never )(?:pulled|ingested|landed)\b/.test(t)) {
    return true;
  }
  return false;
}

/**
 * Live signals summary, or an injected test summary.
 * `null` = no scorecard state (honest fallback). `{}` = empty session.
 * @param {{ summary?: object|null, window?: Window }} [opts]
 * @returns {object|null}
 */
export function readScorecardSummary(opts = {}) {
  if (Object.prototype.hasOwnProperty.call(opts, "summary")) {
    return opts.summary;
  }
  try {
    const win = opts.window || (typeof window !== "undefined" ? window : null);
    const handle = win && win.__luxonSignals;
    if (typeof handle === "function") return handle();
    if (handle && typeof handle.summary === "function") return handle.summary();
  } catch {
    /* probe is optional */
  }
  return null;
}

function _preflightLine(opts) {
  if (Array.isArray(opts.files)) {
    const model = classifyIngestQueue(opts.files, {
      dwgConvertAvailable: Boolean(opts.dwgConvertAvailable),
    });
    const s = summarizeIngestPreflight(model);
    if (s.level === "empty") return "";
    return tr(s.headline);
  }
  const root = opts.document?.querySelector?.("[data-ingest-honesty]");
  if (!root) return "";
  const level = String(root.dataset.level || "");
  if (!level || level === "empty") return "";
  return (
    root.querySelector("[data-ingest-preflight-headline]")?.textContent?.trim() ||
    ""
  );
}

/**
 * Ingest-ETL ledger lines when the droplet wrote one (loop_context glance).
 * Injectable for tests via opts.ingestEtl; no glance → no lines (honest).
 * @param {object} opts
 * @returns {string[]}
 */
export function ledgerLines(opts = {}) {
  const glance = Object.prototype.hasOwnProperty.call(opts, "ingestEtl")
    ? opts.ingestEtl
    : lastIngestEtl();
  if (!glance || typeof glance !== "object" || !glance.present) return [];
  const files = Number(glance.files || 0);
  const rows = [];
  if (typeof glance.part_index_rows === "number") {
    rows.push(`${tr("part rows")}: ${glance.part_index_rows}`);
  }
  if (typeof glance.boq_lines_rows === "number") {
    rows.push(`${tr("BOQ lines")}: ${glance.boq_lines_rows}`);
  }
  if (typeof glance.rcd_baseline_proposal_rows === "number") {
    rows.push(`${tr("RCD proposals")}: ${glance.rcd_baseline_proposal_rows}`);
  }
  if (typeof glance.plan_index_rows === "number") {
    rows.push(`${tr("plan rows")}: ${glance.plan_index_rows}`);
  }
  if (!files && !rows.length) return [];
  const parts = [`${Number(glance.extracted || 0)} ${tr("extracted")}`];
  const dwg = Number(glance.stored_not_extracted || 0);
  if (dwg) parts.push(`${dwg} ${tr("stored, not extracted (DWG needs convert)")}`);
  const exp = Number(glance.needs_export || 0);
  if (exp) parts.push(`${exp} ${tr("need export (Revit/SketchUp)")}`);
  const inv = Number(glance.inventoried || 0);
  if (inv) parts.push(`${inv} ${tr("inventoried")}`);
  const lines = [
    `${tr("Extract ledger")}: ${files} ${tr("files")} — ${parts.join(" · ")}`,
  ];
  if (rows.length) lines.push(rows.join(" · "));
  const fams = glance.families;
  if (fams && typeof fams === "object" && !Array.isArray(fams)) {
    const bits = [];
    if (Number(fams.vendor_declared) > 0) {
      bits.push(`${Number(fams.vendor_declared)} ${tr("vendor files")}`);
    }
    if (Number(fams.bid_commercial) > 0) {
      bits.push(`${Number(fams.bid_commercial)} ${tr("commercial files")}`);
    }
    if (Number(fams.rcd_content) > 0) {
      bits.push(`${Number(fams.rcd_content)} ${tr("RCD files")}`);
    }
    if (bits.length) lines.push(`${tr("Families")}: ${bits.join(" · ")}`);
  }
  return lines;
}

function _extractionLine(opts) {
  try {
    const snap = liveYellowSnap(opts);
    if (!sessionIsLive(snap)) return "";
    const waiting = waitingOnViewModel({ ...snap, hasSession: true });
    const sig = String(waiting.signal || "");
    if (sig !== "process" && sig !== "open_published" && sig !== "needs_process") {
      return "";
    }
    return translateAnnouncement(waiting.shortLine || waiting.label || "");
  } catch {
    return "";
  }
}

/**
 * @param {object} [opts]
 * @returns {{
 *   answer: string,
 *   pathwayId: string,
 *   buttonLabel: string,
 *   available: boolean,
 *   healthy: boolean,
 *   deficiencies: Array<{id:string,label:string,detail:string,status:string,pathwayId:string}>,
 *   passed: number,
 *   total: number,
 * }}
 */
export function buildIngestDoctorReply(opts = {}) {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const summary = readScorecardSummary(opts);
  if (summary == null) {
    return {
      answer: [
        tr("Ingest scorecard is not available"),
        tr("Chat cannot ingest. Add Files → From SharePoint is the door."),
        look,
      ].join("\n"),
      pathwayId: "bid_upload",
      buttonLabel: doThisPathwayLabel("bid_upload"),
      available: false,
      healthy: false,
      deficiencies: [],
      passed: 0,
      total: 0,
    };
  }

  const grade = gradeRun(summary);
  const deficient = grade.stages.filter((st) => st.status !== STATUS.PASS);
  const ingestHealthy = grade.stages
    .filter((st) => INGEST_CORE.has(st.id))
    .every((st) => st.status === STATUS.PASS);

  const deficiencies = deficient.map((st) => {
    const path = pathwayForScorecardStage(st.id, summary);
    return {
      id: st.id,
      label: st.label,
      detail: st.detail,
      status: st.status,
      pathwayId: path?.id || "bid_upload",
    };
  });

  const lines = [
    `${tr("Functionality evaluation")}: ${grade.passed}/${grade.total} ${tr("checks passed")}`,
  ];
  if (ingestHealthy) lines.push(tr("Ingest is healthy."));
  for (const d of deficiencies) {
    lines.push(`${tr(d.label)} — ${translateAnnouncement(d.detail)}`);
  }
  const preflight = _preflightLine(opts);
  if (preflight) lines.push(preflight);
  const extraction = _extractionLine(opts);
  if (extraction) lines.push(extraction);
  lines.push(...ledgerLines(opts));
  lines.push(look);

  const pathwayId = deficiencies[0]?.pathwayId || "bid_upload";
  return {
    answer: lines.join("\n"),
    pathwayId,
    buttonLabel: doThisPathwayLabel(pathwayId),
    available: true,
    healthy: ingestHealthy,
    deficiencies,
    passed: grade.passed,
    total: grade.total,
  };
}

/**
 * Paint look-class card + pathway. Does not publish request:open_panel.
 * @param {HTMLElement|null|undefined} bodyEl
 * @param {ReturnType<typeof buildIngestDoctorReply>} reply
 * @param {{ document?: Document }} [opts]
 */
export function paintIngestDoctorTurn(bodyEl, reply, opts = {}) {
  if (!bodyEl || !reply) return;
  const doc = opts.document || bodyEl.ownerDocument || document;
  bodyEl.textContent = "";
  const card = doc.createElement("div");
  card.dataset.ingestDoctorCard = "1";
  card.style.cssText = [
    "margin:0 0 10px",
    "padding:10px 12px",
    "border:1px solid var(--lux-gen, #d6a84b)",
    "border-left:4px solid var(--lux-gen, #d6a84b)",
    "border-radius:8px",
    "background:rgba(214,168,75,0.1)",
    "color:var(--lux-text, #e8eaed)",
    "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
  ].join(";");
  const pre = doc.createElement("pre");
  pre.style.cssText =
    "margin:0 0 10px;white-space:pre-wrap;font:inherit;font-weight:600";
  pre.textContent = reply.answer;
  card.appendChild(pre);
  card.appendChild(
    pathwayButton(reply.buttonLabel, { id: reply.pathwayId }, {
      document: doc,
      primary: true,
    }),
  );
  bodyEl.appendChild(card);
}
