/**
 * Chat circuit-bind doctor — "galing ba sa bid / nahahalo" is SharePoint
 * circuit management, not a Decision Space dump filter.
 *
 * Recites the live bind + pull + transform line. How-to *sharepoint circuit*
 * stays How we talk. Never Process this bid now. Look only.
 */

import { tr } from "./i18n.js";
import { ORG_SHAREPOINT_CIRCUIT_FACE } from "./org_climb_talk.js";
import { WAIT_TICKET_VERSIONS_LABEL } from "./process_vocabulary.js";
import {
  circuitFolderLabelMove,
  circuitModel,
  lastCircuitReading,
  lastCircuitSrc,
} from "./circuit_bind_reading.js";
import { dsClassView, lastClassReading } from "./decision_space_class_face.js";

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchCircuitBindAsk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ");
  if (!t) return false;
  if (/^how (?:do i|to)\b/.test(t) || /^paano\b/.test(t)) return false;
  if (/\bsharepoint circuit\b/.test(t)) return false;
  if (/\bfolder labels\b/.test(t) || /\bproject network\b/.test(t)) return false;
  if (/\bhow teams meet\b/.test(t) || /\bbind that library\b/.test(t)) return false;
  if (/\bare these from this bid\b/.test(t)) return true;
  if (/\bgaling ba sa ibang bid\b/.test(t)) return true;
  if (/\bgaling ba sa (?:this )?bid\b/.test(t)) return true;
  if (/\bbakit boq\b/.test(t)) return true;
  if (/\bwhy (?:is it |are (?:they|these) )?boq\b/.test(t)) return true;
  if (/\bwhich class\b/.test(t) && /\b(?:boq|bid|decision)\b/.test(t)) return true;
  if (/\bnahahalo\b/.test(t)) return true;
  if (/\bfrom this (?:file|bid) only\b/.test(t)) return true;
  if (/\bsaan galing ang decision space\b/.test(t)) return true;
  if (/\bmixed with other (?:bids?|uploads?|projects?)\b/.test(t)) return true;
  if (/\ball platform files\b/.test(t)) return true;
  if (/\bwhich folders?\b/.test(t) && /\b(?:this |the )?(?:pull|bid|circuit)\b/.test(t)) return true;
  if (/\banong folders?\b/.test(t)) return true;
  return false;
}

/**
 * @returns {{ answer: string, buttonLabel: string, pathwayId: string }}
 */
export function buildCircuitBindReply() {
  const look = tr("Chat can read this bid's status. It won't take actions for you.");
  const line = lastCircuitReading();
  const src = lastCircuitSrc();
  const ds = src && src.dsSource && src.dsSource.present ? src.dsSource : null;
  const hasDs = Boolean(ds && Number(ds.count) > 0);
  const door = String(src?.referenced?.door || "").trim().toLowerCase();
  const bound = Boolean(door && door !== "unknown");

  let klass = lastClassReading();
  if (!klass && (hasDs || !bound)) {
    klass = dsClassView({
      bound,
      dsCount: hasDs ? Number(ds.count) : 0,
    });
    if (klass.cls === "A" && !hasDs) klass = null;
  }

  const lines = [tr(ORG_SHAREPOINT_CIRCUIT_FACE)];
  lines.push(line || tr("No SharePoint bind on this bid"));
  if (klass?.line) lines.push(klass.line);
  lines.push(look);

  const folderMove = circuitFolderLabelMove(circuitModel(src || {}));

  let pathwayId = "files";
  let buttonLabel = tr("Open Files — Bind that library →");
  if (klass?.cls === "B" || klass?.cls === "D") {
    pathwayId = klass.pathwayId;
    buttonLabel = klass.buttonLabel;
  } else if (folderMove) {
    pathwayId = folderMove.pathwayId;
    buttonLabel = folderMove.buttonLabel;
  } else if (hasDs) {
    pathwayId = "decision_space";
    buttonLabel = tr("Open Decision Space");
  } else if (bound) {
    pathwayId = "versions";
    buttonLabel = tr(WAIT_TICKET_VERSIONS_LABEL);
  }

  return {
    answer: lines.join("\n"),
    buttonLabel,
    pathwayId,
  };
}

export default { matchCircuitBindAsk, buildCircuitBindReply };
