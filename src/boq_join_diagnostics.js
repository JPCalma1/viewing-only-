/**
 * Unjoined BOQ lines name the authored mark, the section token, and why the
 * join failed, with the door that can resolve it.
 */

import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { installSeamStatusStyles } from "./seam_status_styles.js";

export const BOQ_JOIN_NO_ROOM = "no matching room";
export const BOQ_JOIN_NO_MARK = "no matching Form/Formless mark";

const DOOR_LABEL = Object.freeze({
  boq: "Open BOQ & Scope →",
  formed_formless: "Open Form · Formless · Fix →",
  decision_space: "Open Decision Space →",
});

function text(value) {
  return String(value == null ? "" : value).trim();
}

/** First section_path segment, exact. KING is not GUESTROOM KING. */
function boqSectionToken(sectionPath) {
  return text(sectionPath).split("/")[0].trim();
}

function authoredBoqMark(line) {
  const src = line && typeof line === "object" ? line : {};
  for (const key of ["mark", "item_mark", "itemMark", "code"]) {
    if (src[key] != null && String(src[key]).trim()) return String(src[key]).trim();
  }
  return "";
}

function exactSet(values) {
  return new Set((Array.isArray(values) ? values : []).map((value) => text(value)).filter(Boolean));
}

/**
 * @returns {{ mark: string, sectionToken: string, reason: string, panelId: string }|null}
 */
export function diagnoseBoqJoin(line, ctx = {}) {
  const src = line && typeof line === "object" ? line : {};
  const mark = authoredBoqMark(src);
  const section = text(src.section_path || src.sectionPath || src.section);
  const sectionToken = boqSectionToken(section);
  const rooms = exactSet(ctx.rooms);
  const marks = exactSet(ctx.marks ?? ctx.formMarks);
  const roomHit = Boolean(sectionToken && rooms.has(sectionToken));
  if (!roomHit) {
    return {
      mark,
      sectionToken,
      reason: BOQ_JOIN_NO_ROOM,
      panelId: sectionToken ? "boq" : "decision_space",
    };
  }
  if (!mark || !marks.has(mark)) {
    return {
      mark,
      sectionToken,
      reason: BOQ_JOIN_NO_MARK,
      panelId: "formed_formless",
    };
  }
  return null;
}

export function diagnoseBoqLines(lines, ctx = {}) {
  return (Array.isArray(lines) ? lines : [])
    .map((line) => diagnoseBoqJoin(line, ctx))
    .filter(Boolean);
}

function namedList(value, keys) {
  if (!Array.isArray(value)) return null;
  const out = [];
  for (const item of value) {
    if (typeof item === "string" || typeof item === "number") {
      const named = String(item).trim();
      if (named) out.push(named);
      continue;
    }
    if (!item || typeof item !== "object") continue;
    for (const key of keys) {
      const named = text(item[key]);
      if (named) {
        out.push(named);
        break;
      }
    }
  }
  return out;
}

function firstArray(explicit, candidates) {
  if (Array.isArray(explicit)) return explicit;
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) return candidate;
  }
  return [];
}

/**
 * BOQ lines, rooms, and marks for a join reading.
 * An array passed in is kept, including an empty one. Otherwise the open
 * manifest and DFMA supply the lists. A missing list stays empty.
 * @param {object} [input]
 */
export function resolveLiveBoqJoinInputs(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const manifest = src.manifest && typeof src.manifest === "object" ? src.manifest : null;
  const viewer = manifest?.viewer && typeof manifest.viewer === "object" ? manifest.viewer : null;
  const dfma = src.dfma && typeof src.dfma === "object" ? src.dfma : null;
  const roomKeys = ["name", "label", "title", "id"];
  const markKeys = ["mark", "item_mark", "itemMark", "code", "name"];
  const rooms = firstArray(src.rooms, [
    namedList(viewer?.volumes?.nodes, roomKeys),
    namedList(manifest?.volumes?.nodes, roomKeys),
    namedList(viewer?.places, roomKeys),
    namedList(dfma?.rooms, roomKeys),
  ]);
  const formMarks = firstArray(src.formMarks, [
    namedList(dfma?.marks, markKeys),
    namedList(viewer?.formMarks, markKeys),
    namedList(viewer?.masterlist?.marks, markKeys),
  ]);
  return {
    boqLines: firstArray(src.boqLines, [
      viewer?.boqLines,
      manifest?.boqLines,
      viewer?.boq?.lines,
      viewer?.boq?.rows,
      dfma?.boqLines,
    ]),
    rooms,
    formMarks,
  };
}

export function paintBoqJoinDiagnostics(host, lines, ctx = {}) {
  if (!host) return [];
  const doc = ctx.document || host.ownerDocument || document;
  installSeamStatusStyles(doc);
  const rows = Array.isArray(lines) && lines.some((row) => row && row.reason && row.panelId)
    ? lines
    : diagnoseBoqLines(lines, ctx);
  host.replaceChildren();
  host.dataset.boqJoinDiagnostics = String(rows.length);
  if (!rows.length) return rows;
  const title = doc.createElement("p");
  title.dataset.boqJoinTitle = "1";
  title.textContent = tr("Unjoined BOQ");
  host.appendChild(title);
  for (const row of rows) {
    const item = doc.createElement("div");
    item.dataset.boqJoinRow = "1";
    item.dataset.boqJoinReason = row.reason;
    item.dataset.boqJoinMark = row.mark;
    item.dataset.boqJoinSection = row.sectionToken;
    const label = doc.createElement("span");
    label.textContent = [row.mark, row.sectionToken, tr(row.reason)].filter((bit) => bit !== "").join(" · ");
    item.appendChild(label);
    const door = DOOR_LABEL[row.panelId] || DOOR_LABEL.decision_space;
    item.appendChild(pathwayButton(door, { id: row.panelId }, { quiet: true, document: doc }));
    host.appendChild(item);
  }
  return rows;
}
