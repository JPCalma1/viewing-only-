/**
 * Yellow What's next may echo Chat cadence words (Live · Formations).
 *
 * Echo is a reading on the same chip — not a second GPS card, not a click.
 * Chat stage stays `yellowFromStage`. Yellow click stays `waitingOnViewModel`.
 * Do not merge the brains. Do not return a pathway from this leaf.
 */

import { yellowFromStage, visibleClimbPanelId } from "./stage_yellow.js";
import { liveCadenceLineForDepth } from "./fff_depth_stages.js";
import { bidIsOpened } from "./open_stamps.js";
import { isSosPatternGreen } from "./sos_doctrine.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { tr } from "./i18n.js";

export const YELLOW_CADENCE_ECHO_FACE =
  "Yellow chip may echo Live · Feed · Live · Formations · Live · Detail (Chat cadence words from yellowFromStage). Echo is a reading on the same What's next chip — not a second GPS card. Click stays waitingOnViewModel. Do not merge the brains.";

/**
 * Cadence words Chat already paints. Empty on Quiet / unknown.
 * @param {string|{ stage?: string }|null|undefined} stageOrYellow
 * @returns {string}
 */
export function yellowCadenceEcho(stageOrYellow) {
  const stage =
    stageOrYellow && typeof stageOrYellow === "object"
      ? String(stageOrYellow.stage || "").trim()
      : String(stageOrYellow || "").trim();
  return liveCadenceLineForDepth(stage);
}

/**
 * Echo from the Chat brain only. Returns words, never a pathway.
 * @param {Parameters<typeof yellowFromStage>[0]} [input]
 * @returns {string}
 */
export function cadenceEchoFromYellow(input = {}) {
  return yellowCadenceEcho(yellowFromStage(input));
}

/**
 * Same caches Chat uses. Paint sites pass a snapshot; omitted fields
 * read live stores. Still Chat-brain only.
 * @param {{
 *   bidOpened?: boolean,
 *   bidContext?: object|null,
 *   partTypes?: unknown,
 *   streams?: object|null,
 *   patternGreen?: boolean,
 *   sosLadder?: object|null,
 *   currentPanelId?: string,
 *   document?: Document|null,
 *   needsProcess?: boolean,
 *   processWaiting?: boolean,
 *   onmEvidence?: boolean,
 * }} [input]
 * @returns {string}
 */
export function cadenceEchoForChip(input = {}) {
  const opened =
    input.bidOpened !== undefined
      ? Boolean(input.bidOpened)
      : bidIsOpened(input.bidContext);
  let streams = input.streams;
  if (streams === undefined) {
    try {
      streams = readFffWipStreams()?.streams ?? null;
    } catch {
      streams = null;
    }
  }
  let patternGreen = input.patternGreen;
  if (patternGreen === undefined) {
    if (input.sosLadder !== undefined) {
      patternGreen = isSosPatternGreen(input.sosLadder);
    } else {
      try {
        const cached = readFffWipStreams();
        patternGreen =
          cached?.patternGreen !== undefined
            ? Boolean(cached.patternGreen)
            : undefined;
      } catch {
        patternGreen = undefined;
      }
    }
  }
  return cadenceEchoFromYellow({
    bidOpened: opened,
    partTypes: input.partTypes,
    streams,
    patternGreen,
    currentPanelId:
      input.currentPanelId !== undefined
        ? input.currentPanelId
        : visibleClimbPanelId(input.document),
    needsProcess: input.needsProcess,
    processWaiting: input.processWaiting,
    onmEvidence: input.onmEvidence,
  });
}

/**
 * Append a non-interactive cadence echo. Never a button / second GPS.
 * @param {Document|null|undefined} doc
 * @param {HTMLElement|null|undefined} parent
 * @param {string} echo
 * @param {(s: string) => string} [translate]
 * @returns {HTMLElement|null}
 */
export function appendCadenceEchoSpan(doc, parent, echo, translate = tr) {
  const text = String(echo || "").trim();
  if (!text || !doc || !parent) return null;
  const span = doc.createElement("span");
  span.className = "spine-next-cadence";
  span.dataset.cadenceEcho = "";
  span.textContent = typeof translate === "function" ? translate(text) : text;
  parent.appendChild(span);
  return span;
}
