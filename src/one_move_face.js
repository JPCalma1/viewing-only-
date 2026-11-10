/**
 * One Move — the GPS face of Platform Command.
 *
 * The board computes one honest Do this #1; every other surface used to
 * re-print it (chip, banner, YOUR MOVE, DO THIS row, caption) — testers saw
 * one problem five times ("monitor has too many things going on", 2026-08-14).
 * This module renders THE move exactly once; the full board lives behind a
 * disclosure. One source (buildSharedProblemBoard), one renderer, no echo.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import { pathwayLabelForPanelId } from "./runtime_plain_labels.js";
import { renderFffDepthRail, renderFffDepthZones } from "./fff_depth_zones.js";
import { fffDepthStageColor, oneMoveDepthLine } from "./fff_depth_stages.js";
import { askChatWith } from "./chat_prefill.js";
import { resolutionQueryForRoot } from "./resolution_seek.js";
import {
  fffProgressLine,
  readFffProgress,
  loadFffProgress,
  onFffProgress,
} from "./fff_decision_progress.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { liveOpenBid } from "./live_open_bid.js";

const STYLE_ID = "luxon-one-move-styles";
const LEGACY_PATTERN_IDS = new Set(["fff:pattern_gate", "sos:pattern_family", "sos:pattern"]);
const _liveHostStates = new WeakMap();
const _liveHostUnsubscribers = new WeakMap();

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .one-move {
      margin: 0 0 10px;
      padding: 14px 14px 12px;
      border: 1px solid var(--lux-gen, #d6a84b);
      border-radius: 10px;
      background: rgba(214, 168, 75, 0.07);
      text-align: center;
    }
    .one-move__where {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text-muted, #9aa1ad);
      margin: 0 0 6px;
    }
    .one-move__rung {
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      letter-spacing: 0.06em;
      color: var(--lux-gen, #d6a84b);
      margin: 0 0 8px;
      text-transform: uppercase;
    }
    .one-move .fff-depth__rail { justify-content: center; margin: 0 0 8px; }
    .one-move__title {
      font-size: var(--lux-fs-md, 1rem);
      font-weight: 700;
      color: var(--lux-text, #e5e7eb);
      margin: 0 0 10px;
      line-height: 1.35;
    }
    .one-move__ask {
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 600;
      color: var(--lux-text, #e5e7eb);
      margin: 0 0 10px;
      line-height: 1.4;
    }
    .one-move__actions { margin: 0 0 8px; }
    .one-move__actions [data-pathway] { font-size: var(--lux-fs-xs, 0.8rem); }
    .one-move__after {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text-muted, #9aa1ad);
      margin: 0 0 6px;
      line-height: 1.4;
    }
    .one-move__fff {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text-muted, #9aa1ad);
      margin: 0 0 6px;
      line-height: 1.4;
    }
    .one-move__why { text-align: left; margin: 4px 0 0; }
    .one-move__why summary {
      cursor: pointer;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text-muted, #9aa1ad);
      text-align: center;
    }
    .one-move__why p {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: var(--lux-text, #cfd3da);
      margin: 6px 0 0;
      line-height: 1.45;
    }
    .one-move--quiet { border-color: var(--lux-ok, #6fbf73); background: rgba(111, 191, 115, 0.06); }
    .one-move--quiet .one-move__rung { color: var(--lux-ok, #6fbf73); }
    .platform-full-board > summary {
      cursor: pointer;
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 600;
      color: var(--lux-text-muted, #9aa1ad);
      padding: 6px 2px;
      list-style: revert;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * Snapshot identity line — where am I (never invents).
 * @param {object|null|undefined} bid  bidContext
 * @returns {string}
 */
export function oneMoveWhereLine(bid) {
  const b = bid && typeof bid === "object" ? bid : {};
  const project = String(b.project || "").trim();
  const bidSlug = String(b.bid || "").trim();
  const version = String(b.version || "").trim();
  const parts = [];
  if (project && bidSlug) parts.push(`${project} · ${bidSlug}`);
  else if (project || bidSlug) parts.push(project || bidSlug);
  if (version) parts.push(`Snapshot ${version}`);
  return parts.join(" · ");
}

/**
 * "Rung x of 5 — Label" from the board evidence rungs (honest progress).
 * @param {{ label: string, state: string }[]|null|undefined} rungs
 * @returns {string}
 */
export function oneMoveRungLine(rungs) {
  const rows = Array.isArray(rungs) ? rungs : [];
  if (!rows.length) return "";
  const patternIdx = rows.findIndex((r) => r?.id === "pattern" && r?.state === "owed");
  const owedIdx =
    patternIdx >= 0 ? patternIdx : rows.findIndex((r) => r?.state === "owed");
  if (owedIdx >= 0) {
    return `Rung ${owedIdx + 1} of ${rows.length} — ${rows[owedIdx].label}`;
  }
  if (rows.every((r) => r?.state === "cleared")) {
    return `All ${rows.length} rungs cleared`;
  }
  return "";
}

/**
 * Pure One Move model from the Shared problem board result.
 * @param {object|null|undefined} board  buildSharedProblemBoard result
 * @param {{ bidContext?: object|null, fffProgress?: object|null }} [opts]
 * @returns {{
 *   quiet: boolean,
 *   whereLine: string,
 *   rungLine: string,
 *   moveTitle: string,
 *   panelId: string,
 *   buttonLabel: string,
 *   whyLine: string,
 *   howLine: string,
 *   askLine: string,
 *   afterLine: string,
 *   moreCount: number,
 *   depthStages: object|null,
 * }}
 */
export function buildOneMoveModel(board, opts = {}) {
  const b = board && typeof board === "object" ? board : {};
  const problems = Array.isArray(b.problems) ? b.problems : [];
  const top = problems[0] || null;
  const whereLine = oneMoveWhereLine(opts.bidContext);
  const fff = opts.fffProgress?.rows > 0 ? opts.fffProgress : null;
  const fffLine = fffProgressLine(fff);
  const depthStages =
    b.depthStages && typeof b.depthStages === "object" ? b.depthStages : null;
  // One progress language: FFF depth when present; SOS 5-rung only as fallback.
  const rungLine =
    oneMoveDepthLine(depthStages) || (fff ? "" : oneMoveRungLine(b.evidenceRungs));
  if (fff && fff.open > 0) {
    return {
      quiet: false,
      whereLine,
      rungLine,
      moveTitle: "",
      fffLine,
      panelId: "decision_space",
      buttonLabel: `Do this: ${pathwayLabelForPanelId("decision_space")}`,
      whyLine: "",
      howLine: "",
      askLine: "",
      afterLine: "",
      moreCount: problems.length + Math.max(0, Number(b.hiddenCount) || 0),
      depthStages,
    };
  }
  if (!top) {
    return {
      quiet: true,
      whereLine,
      rungLine,
      fffLine,
      moveTitle:
        depthStages?.active === "quiet" || String(b.secondGearLine || "").trim()
          ? "Detail engineered — operations can produce (as-built). That's the end."
          : "No open problems on this bid — Approve stays in-panel.",
      panelId: "",
      buttonLabel: "",
      whyLine: String(b.climbPhase || "").trim(),
      howLine: "",
      askLine: "",
      afterLine: "",
      moreCount: 0,
      depthStages,
    };
  }
  const panelId = String(top.panelId || "").trim() || "manufacturing";
  const hidden = Math.max(0, Number(b.hiddenCount) || 0);
  return {
    quiet: false,
    whereLine,
    rungLine,
    moveTitle: String(top.title || "").trim(),
    fffLine,
    panelId,
    buttonLabel: `Do this: ${pathwayLabelForPanelId(panelId)}`,
    whyLine: String(top.evidence || "").trim(),
    howLine: String(b.clearHowLine || top.clearHow || "").trim(),
    askLine: fff && LEGACY_PATTERN_IDS.has(top.id)
      ? ""
      : String(
          b.askLine || top.resolutionQuery || resolutionQueryForRoot(top.id) || "",
        ).trim(),
    afterLine: String(b.afterClearLine || top.afterClearHint || "").trim(),
    moreCount: Math.max(0, problems.length - 1) + hidden,
    depthStages,
  };
}

/**
 * Render the One Move face (replaces host children).
 * @param {HTMLElement} host
 * @param {ReturnType<typeof buildOneMoveModel>} model
 * @param {{ document?: Document }} [opts]
 */
export function renderOneMoveFace(host, model, opts = {}) {
  if (!host || !model) return;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  host.replaceChildren();
  const box = doc.createElement("div");
  box.className = model.quiet ? "one-move one-move--quiet" : "one-move";
  box.dataset.oneMove = "1";
  const activeHue =
    !model.quiet ? fffDepthStageColor(model.depthStages?.active) : null;
  if (activeHue) {
    box.dataset.depthStage = String(model.depthStages.active);
    box.style.borderColor = activeHue.border;
    box.style.background = activeHue.bg;
  }

  if (model.whereLine) {
    const where = doc.createElement("p");
    where.className = "one-move__where";
    where.dataset.oneMoveWhere = "1";
    where.textContent = model.whereLine;
    box.appendChild(where);
  }
  if (model.rungLine) {
    const rung = doc.createElement("p");
    rung.className = "one-move__rung";
    rung.dataset.oneMoveRung = "1";
    rung.textContent = tr(model.rungLine);
    if (activeHue) rung.style.color = activeHue.fg;
    box.appendChild(rung);
  }
  if (model.depthStages) {
    renderFffDepthRail(box, model.depthStages, { document: doc });
  }
  const title = doc.createElement("p");
  title.className = "one-move__title";
  title.dataset.oneMoveTitle = "1";
  title.textContent =
    !model.quiet && model.fffLine && !model.moveTitle
      ? `${tr("Your one move:")} ${model.fffLine}`
      : model.quiet
        ? tr(model.moveTitle)
        : `${tr("Your one move:")} ${tr(model.moveTitle)}`;
  box.appendChild(title);
  if (model.fffLine && (model.quiet || model.moveTitle)) {
    const fff = doc.createElement("p");
    fff.className = "one-move__fff";
    fff.dataset.oneMoveFff = "1";
    fff.textContent = model.fffLine;
    box.appendChild(fff);
  }
  if (!model.quiet && model.askLine) {
    const ask = doc.createElement("p");
    ask.className = "one-move__ask";
    ask.dataset.oneMoveAsk = "1";
    ask.textContent = tr(model.askLine);
    const askBtn = doc.createElement("button");
    askBtn.type = "button";
    askBtn.className = "one-move__ask-btn";
    askBtn.dataset.oneMoveAskBtn = "1";
    askBtn.textContent = tr("Ask Chat this");
    askBtn.addEventListener("click", () => {
      askChatWith(doc, model.askLine, (topic, payload) => (opts.publish || window.eventBus?.publish)?.call(window.eventBus, topic, payload));
    });
    ask.append(" ", askBtn);
    box.appendChild(ask);
  }

  if (!model.quiet && model.panelId) {
    const actions = doc.createElement("div");
    actions.className = "one-move__actions";
    actions.appendChild(
      pathwayButton(model.buttonLabel, { id: model.panelId }, {
        primary: true,
        next: true,
        document: doc,
      }),
    );
    box.appendChild(actions);
  }
  if (model.afterLine) {
    const after = doc.createElement("p");
    after.className = "one-move__after";
    after.dataset.oneMoveAfter = "1";
    after.textContent = tr(model.afterLine);
    box.appendChild(after);
  }
  if (model.whyLine || model.howLine) {
    const why = doc.createElement("details");
    why.className = "one-move__why";
    why.dataset.oneMoveWhy = "1";
    const sum = doc.createElement("summary");
    sum.textContent =
      tr("Why & how") + (model.moreCount > 0 ? ` · +${model.moreCount} ${tr("more in full board")}` : "");
    why.appendChild(sum);
    if (model.whyLine) {
      const p = doc.createElement("p");
      p.textContent = tr(model.whyLine);
      why.appendChild(p);
    }
    if (model.howLine) {
      const p = doc.createElement("p");
      p.textContent = tr(model.howLine);
      why.appendChild(p);
    }
    box.appendChild(why);
  }
  host.appendChild(box);
}

/**
 * One-call paint for panels that already built the board.
 * @param {HTMLElement} host
 * @param {object|null} board
 * @param {object|null} [bid]  bidContext
 * @param {{ fffProgress?: object|null }} [opts]
 */
export function renderOneMoveFromBoard(host, board, bid = null, opts = {}) {
  const prefix = prefixFromBidContext(bid);
  const progress =
    "fffProgress" in opts ? opts.fffProgress : readFffProgress(prefix);
  _paintFromBoard(host, board, bid, progress);
  if ("fffProgress" in opts || !prefix || !host) return;

  _liveHostStates.set(host, { board, bid, prefix });
  let unsubscribe = _liveHostUnsubscribers.get(host);
  if (!unsubscribe) {
    unsubscribe = onFffProgress((nextProgress, nextPrefix) => {
      const state = _liveHostStates.get(host);
      if (!host.isConnected) {
        unsubscribe();
        _liveHostUnsubscribers.delete(host);
        _liveHostStates.delete(host);
        return;
      }
      if (state && nextPrefix === state.prefix) {
        _paintFromBoard(host, state.board, state.bid, nextProgress);
      }
    });
    _liveHostUnsubscribers.set(host, unsubscribe);
  }
  void loadFffProgress(prefix, { getOpenBid: liveOpenBid });
}

function _paintFromBoard(host, board, bid, progress) {
  const model = buildOneMoveModel(board, { bidContext: bid, fffProgress: progress });
  renderOneMoveFace(host, model);
  if (!host || !model.depthStages) return;
  const zoneHost = (host.ownerDocument || document).createElement("div");
  zoneHost.dataset.role = "fff-depth-zones-host";
  host.appendChild(zoneHost);
  renderFffDepthZones(zoneHost, model.depthStages, {
    omitPathway: true,
    showRail: false,
    panelId: model.panelId,
    document: host.ownerDocument || document,
  });
}

/**
 * Disclosure wrapper for the full board — everything One Move demotes.
 * Content stays in the DOM (specs and power users keep their surface).
 * @param {Document} doc
 * @param {HTMLElement[]} hosts  sections to demote, in order
 * @returns {HTMLDetailsElement}
 */
export function buildFullBoardDisclosure(doc, hosts) {
  const details = doc.createElement("details");
  details.className = "platform-full-board";
  details.dataset.platformFullBoard = "1";
  const summary = doc.createElement("summary");
  summary.textContent = tr("Show full board — problems, streams, production detail");
  details.appendChild(summary);
  for (const h of hosts) {
    if (h) details.appendChild(h);
  }
  return details;
}
