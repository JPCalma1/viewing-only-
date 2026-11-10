/**
 * OE Co-Pilot drive — the operator sees the portal move.
 *
 * Navigate-class only: switch the spine tab, open the yellow GPS panel,
 * pulse the chrome, keep a HUD so Chat closing does not lose the copilot.
 * Never silent Approve / Process / Chat ingest.
 *
 * Closed loop: OpenClaw `loop_context` (read) hydrates part_types; notes
 * compact formed_formless when the pack carries it (gateway TTL, not a
 * Chat-only S3 walk). Drive re-steers GPS once. Look only re-paints Chat.
 * Quiet keep going does not bounce to Versions. Fail-open.
 */

import { TOPICS } from "./event_topics.js";
import * as eventBus from "./event_bus.js";
import { pathwayButton } from "./pathway_button.js";
import { doThisPathwayLabel } from "./runtime_plain_labels.js";
import { yellowFromStage } from "./stage_yellow.js";
import { bidIsOpened } from "./runtime_waiting_on.js";
import { compactPatternFromMemory } from "./compact_pattern_memory.js";
import {
  bidContext as _bidContext,
  dfmaState as _dfmaState,
} from "./state/stores.js";
import { prefixFromBidContext } from "./active_bid_prefix.js";
import {
  fetchLoopContext,
  noteEvidenceFromLoopContext,
  noteGenerationFromLoopContext,
  noteIngestEtlFromLoopContext,
  notePartsBankFromLoopContext,
  notePrecedentFromLoopContext,
  streamsFromLoopContext,
} from "./loop_context_client.js";
import { partsBankTypeCount } from "./empty_inputs_clearance.js";
import { paintOeDecisionOptions } from "./oe_copilot_options.js";
import {
  buildOeClimbLedger,
  paintOeClimbLedger,
  seedOeClimbLedgerPack,
} from "./oe_climb_ledger.js";
import { attachOeDecideGlance } from "./oe_decide_glance.js";
import { tr } from "./i18n.js";
import { noteFffWipStreams, readFffWipStreams } from "./platform_fff_wip.js";
import {
  oeStageAreaForDepth,
  oeStagingHue,
} from "./oe_copilot_staging.js";

const PULSE_MS = 1800;
const HUD_Z = "12000";

function _bus(opts) {
  return opts.eventBus && typeof opts.eventBus.publish === "function"
    ? opts.eventBus
    : eventBus;
}

function _doc(opts) {
  return opts.document || (typeof document !== "undefined" ? document : null);
}

function _read(store) {
  return store && typeof store.get === "function" ? store.get() : null;
}

/** Quiet has no panel — do not coerce empty GPS to Versions. */
function _followStartPanel(move) {
  if (String(move?.direction || "").trim() === "quiet") return "";
  const raw = move?.pathwayId;
  if (raw === "") return "";
  return String(raw || "versions");
}

function _ensureDriveCss(doc) {
  if (!doc || doc.getElementById("oe-copilot-drive-css")) return;
  const style = doc.createElement("style");
  style.id = "oe-copilot-drive-css";
  style.textContent = [
    "[data-oe-copilot-driving='1']{",
    "outline:2px solid var(--lux-go,#5ec06d);outline-offset:2px;",
    "animation:oe-copilot-pulse var(--luxon-motion-slow,.35s) var(--luxon-ease-standard,ease) 4;",
    "}",
    "@keyframes oe-copilot-pulse{0%,100%{outline-color:var(--lux-go,#5ec06d)}50%{outline-color:transparent}}",
    "[data-oe-copilot-hud]{position:fixed;top:8px;left:50%;transform:translateX(-50%);",
    "z-index:" + HUD_Z + ";max-width:min(560px,calc(100vw - 24px));",
    "padding:8px 10px;border-radius:8px;font:12px/1.4 ui-sans-serif,system-ui,sans-serif;",
    "color:var(--lux-text,#e8eaed);box-shadow:0 8px 24px rgba(0,0,0,.35);}",
  ].join("");
  doc.head.appendChild(style);
}

/**
 * @param {Document} doc
 * @param {string} stageId
 */
export function pulseOeCopilotChrome(doc, stageId) {
  if (!doc) return [];
  _ensureDriveCss(doc);
  const nodes = [];
  const tab = doc.querySelector(`.spine-tab[data-stage="${stageId}"]`);
  if (tab) nodes.push(tab);
  const yellow = doc.querySelector("[data-spine-next]");
  if (yellow) nodes.push(yellow);
  for (const el of nodes) el.setAttribute("data-oe-copilot-driving", "1");
  const win = doc.defaultView || (typeof window !== "undefined" ? window : null);
  if (win && typeof win.setTimeout === "function") {
    win.setTimeout(() => {
      for (const el of nodes) el.removeAttribute("data-oe-copilot-driving");
    }, PULSE_MS);
  }
  return nodes;
}

function _hudRoot(doc) {
  if (!doc) return null;
  _ensureDriveCss(doc);
  let el = doc.querySelector("[data-oe-copilot-hud]");
  if (el) return el;
  el = doc.createElement("div");
  el.dataset.oeCopilotHud = "1";
  el.setAttribute("role", "status");
  doc.body.appendChild(el);
  return el;
}

/**
 * @param {Document|null} doc
 * @param {object} move
 * @param {{ loopLine?: string, loopPack?: object|null, failLine?: string, eventBus?: { publish?: Function } }} [opts]
 */
export function paintOeCopilotHud(doc, move, opts = {}) {
  const hud = _hudRoot(doc);
  if (!hud || !move) return null;
  const hue = oeStagingHue(move.direction);
  const area = oeStageAreaForDepth(move.direction);
  hud.style.background = hue.tint;
  hud.style.border = `1px solid ${hue.accent}`;
  hud.style.borderLeft = `4px solid ${hue.accent}`;
  hud.textContent = "";
  const title = doc.createElement("div");
  title.style.cssText = "font-weight:700;margin:0 0 4px";
  title.textContent = tr("Co-pilot driving · {depth} ({title})")
    .replace("{depth}", tr(area.depthLabel))
    .replace("{title}", tr(area.title));
  const loop = doc.createElement("div");
  loop.dataset.oeCopilotLoop = "1";
  loop.style.cssText = "opacity:.9;margin:0 0 8px";
  loop.textContent = String(opts.loopLine || tr("OpenClaw re-read…"));
  hud.append(title, loop);
  const options = Array.isArray(move.options) ? move.options : [];
  if (options.length) {
    paintOeDecisionOptions(hud, options, {
      document: doc,
      stage: move.direction,
    });
    // HUD survives Chat close — it gets the same Decide glance as the card.
    if (opts.skipDecideGlance !== true) {
      attachOeDecideGlance(hud, {
        document: doc,
        prefix:
          opts.prefix !== undefined
            ? opts.prefix
            : prefixFromBidContext(_read(opts.bidContextStore || _bidContext)),
        fetchGlance: opts.fetchDecideGlance,
      });
    }
  } else {
    const row = doc.createElement("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center";
    row.appendChild(
      pathwayButton(move.buttonLabel || doThisPathwayLabel(move.pathwayId), {
        id: move.pathwayId,
      }, { document: doc, primary: true }),
    );
    hud.appendChild(row);
  }
  const tail = doc.createElement("div");
  tail.dataset.oeHudTail = "1";
  hud.appendChild(tail);
  paintOeClimbLedger(
    hud,
    buildOeClimbLedger(opts.loopPack ?? seedOeClimbLedgerPack(), move, {
      failLine: opts.failLine,
    }),
    { document: doc, before: tail },
  );
  const row = doc.createElement("div");
  row.style.cssText =
    "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px";
  const back = doc.createElement("button");
  back.type = "button";
  back.dataset.oeCopilotBackChat = "1";
  back.textContent = tr("Back to Chat →");
  back.style.cssText =
    "margin:0;padding:6px 10px;border-radius:6px;border:1px solid #4a5568;background:transparent;color:inherit;cursor:pointer;font:inherit";
  back.addEventListener("click", () => {
    try {
      _bus(opts).publish?.(TOPICS.REQUEST_OPEN_PANEL, {
        id: "chat",
        source: "oe_copilot_hud",
      });
    } catch {
      /* best-effort */
    }
  });
  const switchBid = pathwayButton(tr("Switch in Versions →"), { id: "versions" }, {
    document: doc,
    quiet: true,
  });
  switchBid.dataset.oeCopilotSwitch = "1";
  const dismiss = doc.createElement("button");
  dismiss.type = "button";
  dismiss.setAttribute("aria-label", tr("Dismiss co-pilot HUD"));
  dismiss.textContent = "×";
  dismiss.style.cssText =
    "margin-left:auto;padding:4px 8px;border:0;background:transparent;color:inherit;cursor:pointer;font:16px/1 sans-serif";
  dismiss.addEventListener("click", () => {
    try {
      hud.remove();
    } catch {
      /* idempotent */
    }
  });
  row.append(back, switchBid, dismiss);
  tail.appendChild(row);
  return hud;
}

/**
 * OpenClaw loop_context follow — fail-open, one re-steer max (drive only).
 *
 * @param {object} move
 * @param {object} [opts]
 * @returns {Promise<{
 *   ok: boolean,
 *   line: string,
 *   panelId: string,
 *   retried: boolean,
 *   streams?: object|null,
 *   partTypes?: number|null,
 *   stage?: string,
 * }>}
 */
export async function oeCopilotOpenClawFollow(move, opts = {}) {
  const readContext =
    opts.readContext || (() => _read(opts.bidContextStore || _bidContext));
  const ctx = readContext();
  const prefix = prefixFromBidContext(ctx);
  const panelId = _followStartPanel(move);
  const steer = opts.steer !== false && move?.drive === true;
  if (!prefix || !bidIsOpened(ctx)) {
    return {
      ok: false,
      line: "OpenClaw: no open bid — GPS stays Feed.",
      panelId,
      retried: false,
    };
  }
  let pack = null;
  try {
    pack = opts.fetchLoopContext
      ? await opts.fetchLoopContext(prefix)
      : await fetchLoopContext(prefix, opts.gatewayFetch);
  } catch {
    pack = null;
  }
  if (pack == null) {
    return {
      ok: false,
      line: "OpenClaw unreachable — yellow GPS stays client evidence.",
      panelId,
      retried: false,
    };
  }
  notePartsBankFromLoopContext(pack);
  noteIngestEtlFromLoopContext(pack);
  noteEvidenceFromLoopContext(pack);
  noteGenerationFromLoopContext(pack);
  notePrecedentFromLoopContext(pack);
  const fromPack = streamsFromLoopContext(pack);
  if (fromPack) noteFffWipStreams(fromPack);
  const partTypes = partsBankTypeCount(pack);
  const dfma = opts.dfma !== undefined ? opts.dfma : _read(opts.dfmaStore || _dfmaState);
  const cached = readFffWipStreams();
  const patternGreen = compactPatternFromMemory({
    sosLadder: dfma && dfma.sosLadder,
    cachedPatternGreen: cached.patternGreen,
  });
  const streams =
    fromPack ||
    (opts.streams !== undefined ? opts.streams : cached.streams);
  const yellow = yellowFromStage({
    bidOpened: true,
    partTypes,
    streams,
    patternGreen,
    onmEvidence: opts.onmEvidence,
  });
  const nextPanel = String(yellow.panelId || "").trim();
  const nextStage = String(yellow.stage || move.direction || "feed");
  const gpsFace = nextPanel
    ? doThisPathwayLabel(nextPanel)
    : String(yellow.label || "").trim();
  const line = `OpenClaw loop_context · types=${partTypes} · GPS: ${gpsFace}`;
  if (steer && nextPanel && nextPanel !== panelId) {
    const bus = _bus(opts);
    const area = oeStageAreaForDepth(nextStage);
    try {
      bus.publish?.(TOPICS.REQUEST_SET_STAGE, {
        stage: area.id,
        source: "oe_copilot_openclaw",
      });
      bus.publish?.(TOPICS.REQUEST_OPEN_PANEL, {
        id: nextPanel,
        source: "oe_copilot_openclaw",
      });
    } catch {
      /* best-effort */
    }
    return {
      ok: true,
      line: `${line} — copilot re-steered.`,
      panelId: nextPanel,
      retried: true,
      streams,
      partTypes,
      stage: nextStage,
      pack,
    };
  }
  return {
    ok: true,
    line,
    panelId: nextPanel,
    retried: false,
    streams,
    partTypes,
    stage: nextStage,
    pack,
  };
}

/**
 * Drive the live portal from an OE move. Sync chrome + HUD; OpenClaw follows.
 *
 * @param {object} move
 * @param {object} [opts]
 * @returns {{
 *   stage: string,
 *   panelId: string,
 *   class: "navigate",
 *   loop: Promise<object>,
 * }}
 */
export function driveOeCopilotMove(move, opts = {}) {
  const doc = _doc(opts);
  const bus = _bus(opts);
  const area = oeStageAreaForDepth(move?.direction);
  const stage = String(move?.tabId || area.id || "bring_in");
  const panelId = String(move?.pathwayId || "").trim();
  const drive = move?.drive === true;
  if (drive) {
    try {
      bus.publish?.(TOPICS.REQUEST_SET_STAGE, { stage, source: "oe_copilot" });
    } catch {
      /* best-effort */
    }
    pulseOeCopilotChrome(doc, stage);
    paintOeCopilotHud(doc, { ...move, pathwayId: panelId, direction: move?.direction, buttonLabel: move?.buttonLabel }, {
      loopLine: "OpenClaw re-read…",
      loopPack: seedOeClimbLedgerPack(),
      eventBus: bus,
    });
    if (panelId) {
      try {
        bus.publish?.(TOPICS.REQUEST_OPEN_PANEL, { id: panelId, source: "oe_copilot" });
      } catch {
        /* best-effort */
      }
    }
    try {
      bus.publish?.(TOPICS.AUTONOMY_STEERED, {
        id: `oe:${stage}:${panelId}`,
        command: null,
        stage,
        panelId,
        signal: move?.direction || "feed",
        actionClass: "navigate",
        source: "oe_copilot",
      });
    } catch {
      /* best-effort */
    }
  }
  const loop = oeCopilotOpenClawFollow(move, { ...opts, steer: drive }).then((result) => {
    const hud = doc && doc.querySelector("[data-oe-copilot-hud]");
    const lineEl = hud && hud.querySelector("[data-oe-copilot-loop]");
    if (lineEl) lineEl.textContent = result.line;
    if (hud) {
      paintOeClimbLedger(
        hud,
        buildOeClimbLedger(result.pack ?? seedOeClimbLedgerPack(), move, {
          failLine: result.ok ? "" : result.line,
        }),
        { document: doc },
      );
    }
    return result;
  });
  return { stage, panelId, class: "navigate", drive, loop };
}

export default {
  driveOeCopilotMove,
  oeCopilotOpenClawFollow,
  pulseOeCopilotChrome,
  paintOeCopilotHud,
};
