/**
 * Chat ↔ live SOS signal walk — same Next chip / waiting face the strip shows.
 * Deterministic (zero tokens): keyword ask → live posture + pathway button.
 * Also mounts obvious "stuck?" comfort chips so operators always know where to ask.
 *
 * Until pattern family is green: upstream only (RCD¹ → Parts → Loop Monitor).
 * Aggregation / ONM tip and chip stay gated behind isSosPatternGreen.
 */

import { waitingOnViewModel, sessionIsLive } from "./runtime_waiting_on.js";
import {
  SOS_UPSTREAM_ONE_LINER,
  ONM_AGGREGATION_FACE,
  isSosPatternGreen,
} from "./sos_doctrine.js";
import { pathwayLabelForPanelId, doThisPathwayLabel, whatsNextActionLine, WHATS_NEXT_TAG } from "./runtime_plain_labels.js";
import { readClimbFocus } from "./platform_climb_clarity.js";
import { buildSignalTrail } from "./signal_trail.js";
import { pathwayButton } from "./pathway_button.js";
import { tr } from "./i18n.js";
import { sosComfortChipTip } from "./oe_utterance_coach.js";
import { OE_COPILOT_CHIP } from "./oe_copilot.js";
import {
  FORMATIONS_AFTER_LINE,
  visibleClimbPanelId,
} from "./stage_yellow.js";
import {
  dfmaState as _dfmaState,
  dfmaGate as _dfmaGate,
  nextActionPlan as _nextActionPlan,
  bidContext as _bidContext,
  reuseRatio as _reuseRatio,
  processWaiting as _processWaiting,
  bidNeedsProcess as _bidNeedsProcess,
  runtimeObjective as _runtimeObjective,
} from "./state/stores.js";

/** One-tap comfort prompts — auto-send into the SOS signal walk (upstream-safe). */
export const SOS_COMFORT_CHIPS = Object.freeze([
  Object.freeze({ label: "What's next?", prompt: "what's next" }),
  Object.freeze({ label: "Ano susunod?", prompt: "ano susunod" }),
  Object.freeze({ label: "SOS walk", prompt: "sos" }),
]);

/** Aggregation chip — only mounted when pattern family is green. */
export const SOS_AGGREGATION_CHIP = Object.freeze({
  label: "Aggregation plan",
  prompt: "aggregation planning",
});

/**
 * @param {string} text
 * @returns {boolean}
 */
export function matchSosSignalWalk(text) {
  const t = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (!t) return false;
  // Leave imperative Menu-home hops to chat_actions (sos production → Manufacturing).
  if (/\bsos\s+(production|5|⑤|2|②|handoff)\b/.test(t)) return false;
  if (/\b(open|show|go to)\b/.test(t) && /\b(aggregation plan|onm)\b/.test(t)) {
    return false;
  }
  if (
    /\bnext for (?:the )?(generation|evidence|ingest|opportunity|precedents?|materials?)\b/.test(
      t,
    )
  ) {
    return false;
  }
  if (
    /\b(sos|spine of spine|aggregation plan|aggregation planning|aggregate family|plan aggregate|sos signal|sos climb|sos walk|sos ladder|asg)\b/.test(
      t,
    )
  ) {
    return true;
  }
  // "what's next" / Taglish — look-class live state wins in chat_local_turn;
  // these still match so SOS walk / chips stay complete.
  if (
    /\b(what(?:'s| is)? next|next step|what now|what (?:do i|should i) do|where am i|current (?:state|stage|step)|why am i (?:back|in))\b/.test(
      t,
    ) ||
    /\b(ano(?:ng)?\s+(?:ang\s+)?(next|susunod|gagawin)|bakit\s+(?:ako\s+)?bumalik|hindi\s+ko\s+alam)\b/.test(
      t,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Prefer Loop Monitor / Versions when pattern is not green — never default to ONM.
 * @param {string|null|undefined} pathwayId
 * @param {boolean} patternGreen
 * @returns {string}
 */
function resolveWalkPathwayId(pathwayId, patternGreen) {
  const id = String(pathwayId || "").trim();
  if (!id) return patternGreen ? "loop_monitor" : "versions";
  if (!patternGreen && id === "onm") return "loop_monitor";
  return id;
}

/**
 * @param {object} [opts]
 * @returns {{
 *   answer: string,
 *   pathwayId: string,
 *   buttonLabel: string,
 *   shortLine: string,
 *   alreadyHere?: boolean,
 * }}
 */
export function sosSignalWalkReply(opts = {}) {
  const read = (s) => (s && typeof s.get === "function" ? s.get() : null);
  const dfma = read(opts.dfmaStore || _dfmaState);
  const plan = read(opts.nextPlanStore || _nextActionPlan);
  const gate = read(opts.dfmaGate || _dfmaGate);
  const bidContext = read(opts.bidContextStore || _bidContext);
  const reuse = read(opts.reuseRatio || _reuseRatio);
  const processWaiting = Boolean(read(opts.processWaitingStore || _processWaiting));
  const needsProcess = Boolean(read(opts.needsProcessStore || _bidNeedsProcess));
  const objective = read(opts.objectiveStore || _runtimeObjective);

  const sosLadder = dfma && typeof dfma === "object" ? dfma.sosLadder : null;
  const patternGreen = isSosPatternGreen(sosLadder);

  const snap = {
    gate,
    reuseRatio: reuse,
    objective,
    nextTop: plan && plan.top ? plan.top : null,
    bidContext,
    sosLadder,
    processWaiting,
    needsProcess,
  };
  const live = sessionIsLive(snap);
  const waiting = waitingOnViewModel({ ...snap, hasSession: live });

  if (!live || waiting.state === "quiet") {
    return {
      answer: [
        `${WHATS_NEXT_TAG.toUpperCase()}`,
        "Quiet — no bid open yet. This walk mirrors the yellow What's next button (real readiness only).",
        "DO THIS NOW: open Versions · SOS ① and pick a snapshot.",
        "Stuck later? Chat · SOS Q&A → tap What's next? or type sos.",
        `Order: ${SOS_UPSTREAM_ONE_LINER}`,
      ].join("\n"),
      pathwayId: "versions",
      buttonLabel: doThisPathwayLabel("versions"),
      shortLine: "",
      signal: "quiet",
    };
  }

  const pathId = resolveWalkPathwayId(waiting.pathway?.id, patternGreen);
  const pathLabel = pathwayLabelForPanelId(pathId);
  const face = whatsNextActionLine(waiting) || waiting.shortLine || pathLabel;
  const here =
    opts.currentPanelId !== undefined
      ? String(opts.currentPanelId || "").trim()
      : visibleClimbPanelId(opts.document);
  const alreadyHere = Boolean(here && pathId && here === pathId);
  const lines = [
    `${WHATS_NEXT_TAG.toUpperCase()}`,
    face,
  ];
  if (waiting.detail) lines.push(waiting.detail);
  if (alreadyHere) {
    lines.push(
      `You're already here — finish this beat on ${pathLabel.replace(/\s*→\s*$/, "").trim()}.`,
    );
    if (pathId === "loop_monitor") lines.push(FORMATIONS_AFTER_LINE);
  } else {
    lines.push(`DO THIS NOW: ${pathLabel}.`);
    if (pathId === "loop_monitor") lines.push(FORMATIONS_AFTER_LINE);
  }
  // Aggregation tip only when pattern family is green (detectable signal).
  if (
    patternGreen &&
    (waiting.signal === "sos" ||
      /aggregate|compound|onm/i.test(`${waiting.shortLine || ""} ${waiting.label || ""}`))
  ) {
    lines.push(
      `★ Aggregation plan (${ONM_AGGREGATION_FACE}) = Understand → ONM · aggregate ★ ②→③.`,
    );
  }
  lines.push("Comfort: anytime you freeze → Chat · SOS Q&A → What's next? / sos.");
  lines.push(`Order: ${SOS_UPSTREAM_ONE_LINER}`);
  const trail = buildSignalTrail({
    signal: waiting.signal,
    rootId: readClimbFocus()?.rootCauseId || "",
  });
  if (trail) lines.push(trail);

  return {
    answer: lines.join("\n"),
    pathwayId: pathId,
    buttonLabel: doThisPathwayLabel(pathId),
    shortLine: waiting.shortLine || "",
    signal: waiting.signal || waiting.state || "",
    alreadyHere,
  };
}

/**
 * Paint a loud walk card + primary pathway into a chat turn body; open the panel.
 * @param {HTMLElement|null|undefined} bodyEl
 * @param {ReturnType<typeof sosSignalWalkReply>} walk
 * @param {{ document?: Document }} [opts]
 */
export function paintSosSignalWalkTurn(bodyEl, walk, opts = {}) {
  if (!bodyEl || !walk) return;
  const doc = opts.document || bodyEl.ownerDocument || document;
  bodyEl.textContent = "";
  const card = doc.createElement("div");
  card.dataset.sosWalkCard = "1";
  card.style.cssText = [
    "margin:0 0 10px",
    "padding:10px 12px",
    "border:1px solid var(--lux-info-border, #3a6ea5)",
    "border-left:4px solid var(--lux-info-border, #3a6ea5)",
    "border-radius:8px",
    "background:rgba(58,110,165,0.12)",
    "color:var(--lux-text, #e8eaed)",
    "font:13px/1.45 ui-sans-serif,system-ui,sans-serif",
  ].join(";");
  const pre = doc.createElement("pre");
  pre.style.cssText =
    "margin:0 0 10px;white-space:pre-wrap;font:inherit;font-weight:600";
  pre.textContent = walk.answer;
  card.appendChild(pre);
  card.appendChild(
    pathwayButton(walk.buttonLabel, { id: walk.pathwayId }, {
      document: doc,
      primary: true,
    }),
  );
  bodyEl.appendChild(card);
  // Look-class: Chat paints; yellow / the pathway button owns the click.
}

/**
 * Obvious stuck? chips above the transcript — tap = send SOS walk promptly.
 * Aggregation plan chip mounts only when opts.sosLadder shows pattern green.
 * @param {HTMLElement} host
 * @param {{
 *   inputEl: HTMLTextAreaElement|HTMLInputElement,
 *   send: () => void,
 *   document?: Document,
 *   sosLadder?: object|null,
 * }} opts
 */
export function mountSosComfortChips(host, opts) {
  if (!host || !opts?.inputEl || typeof opts.send !== "function") return () => {};
  const doc = opts.document || host.ownerDocument || document;
  if (host.querySelector("[data-sos-comfort]")) return () => {};

  const wrap = doc.createElement("div");
  wrap.dataset.sosComfort = "1";
  wrap.style.cssText =
    "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px;padding:8px 10px;border:1px solid #3a6ea5;border-radius:8px;background:rgba(58,110,165,0.1)";

  const tip = doc.createElement("span");
  tip.style.cssText = "flex:1 1 100%;font-size:var(--lux-fs-xs, 0.8rem);font-weight:700;color:#9ecbff";
  tip.textContent = tr(sosComfortChipTip());
  wrap.appendChild(tip);

  const chips = [...SOS_COMFORT_CHIPS, OE_COPILOT_CHIP];
  if (isSosPatternGreen(opts.sosLadder)) chips.push(SOS_AGGREGATION_CHIP);

  for (const chip of chips) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "llm-quick-btn";
    b.dataset.sosComfortChip = chip.prompt;
    b.textContent = tr(chip.label);
    b.title = tr(`Send: ${chip.prompt}`);
    b.style.cssText =
      "font-weight:700;border-color:#3a6ea5;color:#9ecbff;background:#1b1e25";
    b.addEventListener("click", () => {
      opts.inputEl.value = chip.prompt;
      opts.send();
    });
    wrap.appendChild(b);
  }
  host.insertBefore(wrap, host.firstChild);
  return () => {
    try {
      wrap.remove();
    } catch {
      /* idempotent */
    }
  };
}
