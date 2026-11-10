/**
 * OE climb ledger — the harness answers, the human holds the gate.
 *
 * Renders inside the OE Co-Pilot chat card (and the drive HUD): what
 * OpenClaw already filled from evidence versus the one thing that waits
 * on a person. First paint may seed from client caches (`last*` /
 * part_types / FFF WIP) — never invented `present: true`. Pending only
 * when the seed is empty and the re-read is still in flight. A failed
 * follow is a fail row, not leftover pending.
 *
 * Attribution is sealed: humans gate, silence is not consent; the
 * platform stays alive and idling — it re-reads when new RCD² lands and
 * it never Approves. Not a Hold ledger (Hold = output retention), not a
 * second GPS. Text only — yellow What's next owns the click.
 */

import { problemDepthStageForId } from "./fff_depth_stages.js";
import { depthForWaitingSignal } from "./fff_signal_depth.js";
import { buildSignalTrail } from "./signal_trail.js";
import { tr } from "./i18n.js";
import {
  lastEvidence,
  lastGeneration,
  lastIngestEtl,
  lastPrecedent,
} from "./loop_context_client.js";
import { summarizeFormedFormlessStreams } from "./formed_formless.js";
import { readFffWipStreams } from "./platform_fff_wip.js";
import { nextActionPlan, partsBankPartTypes } from "./state/stores.js";
import { buildPathAhead, PATH_AHEAD_FENCE, PATH_AHEAD_HEAD } from "./visible_climb.js";
import { ensureHarnessTypography } from "./harness_typography.js";

const REREAD_LINE =
  "Alive and idling — OpenClaw re-reads. New RCD² returns the unresolved Ask to Do this #1. It never Approves.";

const HUMAN_HOLD_LINE = "You hold this — humans gate. Silence is not consent.";

function _n(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * First-paint seed from caches the Open already noted. Absent keys stay
 * absent — never invent `present: true` to fill a gap.
 * @returns {object|null}  null when nothing honest is cached
 */
export function seedOeClimbLedgerPack() {
  const pack = {};
  const ingest = lastIngestEtl();
  if (ingest && ingest.present === true) pack.ingest_etl = ingest;
  const evidence = lastEvidence();
  if (evidence && evidence.present === true) pack.evidence = evidence;
  const generation = lastGeneration();
  if (generation && generation.present === true) pack.generation = generation;
  const precedent = lastPrecedent();
  if (precedent && precedent.present === true) pack.precedent = precedent;
  let types = null;
  try {
    types = partsBankPartTypes.get?.();
  } catch {
    types = null;
  }
  // null store = unknown (do not coerce Number(null) → 0). 0 types is honest.
  if (types != null && types !== "") {
    const typed = _n(types);
    if (typed != null) pack.parts_bank = { part_types: typed };
  }
  const cached = readFffWipStreams();
  const streams = cached && cached.streams;
  if (streams && typeof streams === "object") {
    const s = summarizeFormedFormlessStreams(streams);
    if (s.libraryPresent) {
      pack.formed_formless = {
        library_present: true,
        formed_families: s.formedFamilies,
        formless_kits: s.formlessKits,
      };
    }
  }
  return Object.keys(pack).length ? pack : null;
}

function _harnessRows(pack, failLine) {
  const rows = [];
  if (failLine) {
    rows.push({ id: "fail", label: String(failLine) });
  }
  if (pack == null || typeof pack !== "object") {
    if (!rows.length) {
      return [
        {
          id: "pending",
          label:
            "OpenClaw re-read pending — harness answers appear here from evidence, never invented.",
        },
      ];
    }
    return rows;
  }
  const rcd = pack.rcd && typeof pack.rcd === "object" ? pack.rcd : null;
  if (rcd && rcd.present) {
    rows.push({
      id: "rcd",
      label: rcd.approved
        ? `RCD read — approved${rcd.version ? ` (${rcd.version})` : ""}.`
        : "RCD read — present, not approved yet.",
    });
  }
  const bank =
    pack.parts_bank && typeof pack.parts_bank === "object"
      ? pack.parts_bank
      : null;
  const types = bank ? _n(bank.part_types) : null;
  if (types != null) {
    rows.push({
      id: "types",
      label: `Part types minted: ${types} — read from part_index, not typed in.`,
    });
  }
  const fff =
    pack.formed_formless && typeof pack.formed_formless === "object"
      ? pack.formed_formless
      : null;
  if (fff && fff.library_present) {
    const formed = _n(fff.formed_families);
    const formless = _n(fff.formless_kits);
    rows.push({
      id: "fff",
      label: `Form · Formless streams read — ${formed ?? "?"} formed families · ${formless ?? "?"} formless kits.`,
    });
  }
  const ingest =
    pack.ingest_etl && typeof pack.ingest_etl === "object" ? pack.ingest_etl : null;
  if (ingest && ingest.present) {
    rows.push({ id: "ingest", label: "Ingest ledger read — droplet evidence, per-file honesty." });
  }
  const evidence =
    pack.evidence && typeof pack.evidence === "object" ? pack.evidence : null;
  if (evidence && evidence.present) {
    rows.push({
      id: "evidence",
      label: evidence.ledgers_broken
        ? "Evidence chain read — a ledger needs attention."
        : "Evidence chain read — ledgers verify.",
    });
    // As-built maturity (never a percent): the destination the climb serves —
    // the first named gap is the next evidence the co-pilot proposes to land.
    const abState = String(evidence.as_built_state || "");
    if (abState) {
      const abRows = _n(evidence.as_built_rows) ?? 0;
      const gaps = Array.isArray(evidence.as_built_gaps)
        ? evidence.as_built_gaps.filter(Boolean)
        : [];
      rows.push({
        id: "as_built",
        label: gaps.length
          ? `As-built read — ${abState} · ${abRows} row(s) · next evidence: ${gaps[0]}.`
          : `As-built read — ${abState} · ${abRows} row(s) · no named maturity gap.`,
      });
    }
  }
  const generation =
    pack.generation && typeof pack.generation === "object" ? pack.generation : null;
  if (generation && generation.present) {
    rows.push({ id: "generation", label: "Generation echo read — mint state from the droplet." });
  }
  const precedent =
    pack.precedent && typeof pack.precedent === "object" ? pack.precedent : null;
  if (precedent && precedent.present) {
    const scanned = _n(precedent.bids_scanned);
    rows.push({
      id: "precedent",
      label: `Precedent corpus read${scanned != null ? ` — ${scanned} bids scanned` : ""}.`,
    });
  }
  if (!rows.length) {
    rows.push({
      id: "thin",
      label: "Harness read this bid — evidence is still thin. Nothing is invented to fill the gap.",
    });
  }
  return rows;
}

/** Per-row depth: waiting signal + seek root win; the yellow stage backs them. */
function _rowDepth(move) {
  const fromSignal = depthForWaitingSignal(
    move?.signal || "climb_focus",
    move?.seekRootId,
  );
  if (fromSignal === "feed" || fromSignal === "formations" || fromSignal === "detail") {
    return fromSignal;
  }
  const fromRoot = problemDepthStageForId(String(move?.seekRootId || ""));
  if (fromRoot === "feed" || fromRoot === "formations" || fromRoot === "detail") {
    return fromRoot;
  }
  return String(move?.direction || "feed");
}

function _humanRows(move) {
  const rows = [];
  const seek = String(move?.seek || "").trim();
  const stage = _rowDepth(move);
  if (seek && stage !== "quiet") {
    rows.push({ id: "ask", depth: stage, label: seek, hold: true });
  }
  const options = Array.isArray(move?.options) ? move.options : [];
  for (const opt of options) {
    if (opt?.kind === "gate" && !opt.muted) {
      rows.push({
        id: "decide",
        depth: stage,
        label: "Decide — Decision Space: Accept / Reject what holds this bid, with one reason. Vendor Links is in Menu after types exist. A human gate, not Approve.",
        hold: true,
      });
    }
  }
  if (move?.approveReady) {
    rows.push({
      id: "approve",
      depth: stage,
      label: "Ready for Approve — Withdraw waits for your click. Never silent Go.",
      hold: true,
    });
  } else if (move?.needDraft) {
    rows.push({
      id: "draft",
      depth: stage,
      label: "Draft owed in Withdraw before Approve can wait on you.",
      hold: true,
    });
  }
  if (!rows.length) {
    rows.push({
      id: "quiet",
      depth: stage,
      label: "Nothing waits on you this beat — the climb is quiet here.",
      hold: false,
    });
  }
  return rows;
}

/**
 * Pure model. `pack` is the loop_context output, a cache seed, or null.
 * @param {object|null} pack
 * @param {object} move   OE reply (seek, direction, options, approveReady, needDraft)
 * @param {{ failLine?: string, pathAhead?: Array<object>|null }} [opts]
 * @returns {{ harness: Array, human: Array, path: Array, reread: string, holdLine: string }}
 */
export function buildOeClimbLedger(pack, move, opts = {}) {
  // VISIBLE_CLIMB_FACE: the planned steps beyond the current Ask, from the
  // same ranked plan the yellow already tops — painted, never invented.
  // Injectable for tests; defaults to the live store (the seed pattern above).
  let path = opts.pathAhead;
  if (path === undefined) {
    try {
      path = buildPathAhead(nextActionPlan.get?.()?.actions, { skipTop: true });
    } catch {
      path = [];
    }
  }
  return {
    harness: _harnessRows(pack, opts.failLine),
    human: _humanRows(move),
    path: Array.isArray(path) ? path : [],
    // Traceability: signal → root → depth as readable text (humans assist).
    trail: buildSignalTrail({
      signal: String(move?.signal || ""),
      rootId: String(move?.seekRootId || ""),
    }),
    reread: REREAD_LINE,
    holdLine: HUMAN_HOLD_LINE,
  };
}

/**
 * Idempotent paint into the OE card — inserted before [data-oe-notes]
 * (or `opts.before` / [data-oe-hud-tail] on the drive HUD).
 * Text only: no pathway buttons (the OE boxes own those). Open by default
 * — this is the look face; "Why this direction" stays closed.
 * @param {HTMLElement|null} cardEl  the [data-oe-copilot-card] element
 * @param {ReturnType<typeof buildOeClimbLedger>} ledger
 * @param {{ document?: Document, before?: Element|null }} [opts]
 */
export function paintOeClimbLedger(cardEl, ledger, opts = {}) {
  if (!cardEl || !ledger) return null;
  const doc = opts.document || cardEl.ownerDocument || document;
  ensureHarnessTypography(doc);
  const stale = cardEl.querySelector("[data-oe-ledger]");
  if (stale) stale.remove();
  const details = doc.createElement("details");
  details.dataset.oeLedger = "1";
  details.open = true;
  details.style.cssText = "margin:10px 0 0;opacity:.94";
  const summary = doc.createElement("summary");
  summary.style.cssText = "cursor:pointer;opacity:.85";
  summary.textContent = tr("Activity log — what the system did · what waits on you");
  details.appendChild(summary);

  const harnessHead = doc.createElement("div");
  harnessHead.className = "oe-ledger-head";
  harnessHead.style.cssText = "margin:8px 0 2px;font-weight:700;opacity:.75";
  harnessHead.textContent = tr("Done by the system");
  details.appendChild(harnessHead);
  for (const row of ledger.harness) {
    const el = doc.createElement("div");
    el.className = "oe-ledger-row";
    el.dataset.oeLedgerHarness = String(row.id || "");
    el.style.cssText = "margin:2px 0";
    el.textContent = `· ${tr(row.label)}`;
    details.appendChild(el);
  }

  const humanHead = doc.createElement("div");
  humanHead.className = "oe-ledger-head";
  humanHead.style.cssText = "margin:8px 0 2px;font-weight:700;opacity:.75";
  humanHead.textContent = tr("Waiting on you");
  details.appendChild(humanHead);
  for (const row of ledger.human) {
    const el = doc.createElement("div");
    el.className = "oe-ledger-row";
    el.dataset.oeLedgerHuman = String(row.id || "");
    if (row.depth) el.dataset.oeLedgerDepth = String(row.depth);
    el.style.cssText = "margin:2px 0";
    el.textContent = row.hold
      ? `· ${tr(row.label)} — ${tr(ledger.holdLine)}`
      : `· ${tr(row.label)}`;
    details.appendChild(el);
  }

  // PATH AHEAD — the co-pilot's map (VISIBLE_CLIMB_FACE): planned steps with
  // the gate each will hit, so the human can catch the climb mid-path.
  if (Array.isArray(ledger.path) && ledger.path.length) {
    const pathHead = doc.createElement("div");
    pathHead.className = "oe-ledger-head";
    pathHead.style.cssText = "margin:8px 0 2px;font-weight:700;opacity:.75";
    pathHead.textContent = tr(PATH_AHEAD_HEAD);
    details.appendChild(pathHead);
    ledger.path.forEach((row, i) => {
      const el = doc.createElement("div");
      el.className = "oe-ledger-row";
      el.dataset.oeLedgerPath = String(i + 1);
      if (row.depth) el.dataset.oeLedgerPathDepth = String(row.depth);
      el.style.cssText = "margin:2px 0";
      el.textContent = `${i + 1}. ${tr(row.title)} — ${tr(row.gate)}`;
      details.appendChild(el);
    });
    const fence = doc.createElement("div");
    fence.className = "oe-ledger-note";
    fence.dataset.oeLedgerPathFence = "1";
    fence.style.cssText = "margin:2px 0 0;opacity:.6";
    fence.textContent = tr(PATH_AHEAD_FENCE);
    details.appendChild(fence);
  }

  if (ledger.trail) {
    const trail = doc.createElement("div");
    trail.className = "oe-ledger-note";
    trail.dataset.oeLedgerTrail = "1";
    trail.style.cssText = "margin:6px 0 0;opacity:.65";
    trail.textContent = ledger.trail;
    details.appendChild(trail);
  }

  const foot = doc.createElement("div");
  foot.className = "oe-ledger-note";
  foot.dataset.oeLedgerReread = "1";
  foot.style.cssText = "margin:8px 0 0;opacity:.7";
  foot.textContent = tr(ledger.reread);
  details.appendChild(foot);

  const before =
    opts.before ||
    cardEl.querySelector("[data-oe-notes]") ||
    cardEl.querySelector("[data-oe-hud-tail]");
  if (before) cardEl.insertBefore(details, before);
  else cardEl.appendChild(details);
  return details;
}

export default { buildOeClimbLedger, paintOeClimbLedger, seedOeClimbLedgerPack };
