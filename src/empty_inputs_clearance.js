/**
 * Empty fabrication inputs clearance — honest empty bid, not runtime failure.
 *
 * When loop_context shows no parts bank (and optionally no RCD after parts),
 * surface deficiencies for Platform Command / Loop Monitor pathways.
 * Never invents scores, factories, or geometry.
 */

import { mintPendingLine } from "./owner_step_mint_pending.js";
import { formationsIdentified } from "./formed_formless.js";
import { PROCESS_INPUTS_POINTER } from "./process_action_pointers.js";
import {
  OCC_DROPLET_LINE,
  occBlockedFromOpenManifest,
} from "./owner_step_occ_honesty.js";

/**
 * After Open, empty parts bank lives in STEP library — not a Versions bounce.
 * Cold (not Open) still Process/Open in Versions.
 * @param {boolean} bidOpened
 * @returns {"components"|"versions"}
 */
export function partsBankEmptyPanelId(bidOpened) {
  return bidOpened ? "components" : "versions";
}

/**
 * @param {unknown} ctx loop_context payload (or null)
 * @returns {number}
 */
export function partsBankTypeCount(ctx) {
  const pb = ctx && typeof ctx === "object" ? ctx.parts_bank : null;
  if (!pb || typeof pb !== "object") return 0;
  return Math.max(0, Number(pb.part_types) || 0);
}

/**
 * True when loop_context is present and part_types is 0.
 * Missing/null ctx is unknown — do not invent emptiness (board fail-open).
 * @param {unknown} ctx
 */
export function emptyFabricationInputs(ctx) {
  if (ctx == null || typeof ctx !== "object") return false;
  return partsBankTypeCount(ctx) === 0;
}

/**
 * Operator-facing honesty when the runtime loop succeeded but inputs are empty.
 * @param {unknown} [_ctx]
 * @returns {string}
 */
export function emptyInputsHonestyLine(_ctx) {
  return "Runtime OK — bid has no fabrication inputs yet. Clear FFF WIP on Platform Command (Form · Formless · Fix inchoateness).";
}

/** Board evidence when the open snapshot predates the part-split fix. */
export const PARTS_BANK_PRE_SPLIT_EVIDENCE =
  "Runtime loop ran; part_types = 0. This snapshot predates the part-split fix — STEP library cannot mint from it. Re-Process this bid in Versions (uploads untouched), then Open the new snapshot.";

/**
 * Evidence-only Shared problem board rows from loop_context.
 * @param {unknown} ctx
 * @param {{ bidOpened?: boolean, preSplit?: boolean, mintPending?: boolean }} [opts]
 * @returns {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]}
 */
export function emptyInputsBoardProblems(ctx, opts = {}) {
  // Fail-open: no tool result → no invented deficiency rows.
  if (ctx == null || typeof ctx !== "object") return [];
  const partTypes = partsBankTypeCount(ctx);
  const rcd = ctx.rcd;
  const rcdObj = rcd && typeof rcd === "object" ? rcd : {};
  const rcdPresent = Boolean(rcdObj.present || rcdObj.approved);
  const opened = Boolean(opts.bidOpened);
  const mintPending = Boolean(opts.mintPending);
  const preSplit = Boolean(opts.preSplit) && !mintPending;
  /** @type {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]} */
  const rows = [];

  if (partTypes === 0 && !opts.skipPartsBounce) {
    const occBlocked = !mintPending && occBlockedFromOpenManifest(opts);
    rows.push({
      id: "inputs:parts_bank",
      priority: "p1",
      title: occBlocked
        ? "STEP is here — types wait on OCC / the publish droplet"
        : "Parts bank is empty — no fabrication types yet",
      evidence: opened && mintPending
        ? mintPendingLine()
        : opened && preSplit
          ? PARTS_BANK_PRE_SPLIT_EVIDENCE
          : opened && occBlocked
            ? OCC_DROPLET_LINE
          : opened
            ? "Runtime loop ran; part_types = 0. Bid is Open — mint types in STEP library (a .stp preview is not part_types). Types still 0 after mint? Name OCC on the publish droplet, then Re-Process. Re-Process only if the kit was MEP-only."
            : "Runtime loop ran; part_types = 0. Publish / Process a bid with STEP so types exist — vendor catalogues do not create them. part_types=0 must name OCC — not a silent empty bank.",
      // OCC leftover + pre-split: Versions. mint_pending: STEP library.
      panelId:
        opened && (preSplit || occBlocked)
          ? "versions"
          : partsBankEmptyPanelId(opened),
    });
    return rows;
  }

  if (!rcdPresent) {
    rows.push({
      id: "inputs:rcd",
      priority: "p1",
      title: "No RCD while parts bank has types",
      evidence:
        "Parts bank has types; RCD not published/approved — loop cannot rank Intent-backed next steps.",
      panelId: "rcd",
    });
  }

  return rows;
}

/**
 * Pathway hints for Loop Monitor when the parts bank is empty.
 * After Open: STEP library first — unless authored Promote already unlocked
 * Formations; then stay on Loop Monitor (Feed mint can continue).
 * Cold: Request reprocess / Open in Versions.
 * @param {{ bidOpened?: boolean, streams?: object|null }} [opts]
 * @returns {{ label: string, payload: object, why: string }[]}
 */
/**
 * Store-only part_types=0 row when loop_context is still null.
 * Must name OCC — sealed leftover, not a silent empty bank.
 * @param {{ bidOpened?: boolean, mintPending?: boolean, preSplit?: boolean, occBlocked?: boolean }} [opts]
 */
export function partsBankStoreFallbackProblem(opts = {}) {
  const opened = Boolean(opts.bidOpened);
  const mintPending = Boolean(opts.mintPending);
  const preSplit = Boolean(opts.preSplit) && !mintPending;
  const occBlocked = !mintPending && occBlockedFromOpenManifest(opts);
  return {
    id: "inputs:parts_bank",
    priority: "p1",
    title: occBlocked
      ? "STEP is here — types wait on OCC / the publish droplet"
      : "Parts bank is empty — no fabrication types yet",
    evidence:
      opened && mintPending
        ? mintPendingLine()
        : opened && preSplit
          ? PARTS_BANK_PRE_SPLIT_EVIDENCE
          : opened && occBlocked
            ? OCC_DROPLET_LINE
            : opened
              ? "Runtime loop ran; part_types = 0. Bid is Open — mint types in STEP library (a .stp preview is not part_types). Types still 0 after mint? Name OCC on the publish droplet, then Re-Process. Re-Process only if the kit was MEP-only."
              : "Runtime loop ran; part_types = 0. Publish / Process a bid with STEP so types exist — vendor catalogues do not create them. part_types=0 must name OCC — not a silent empty bank.",
    panelId:
      opened && (preSplit || occBlocked)
        ? "versions"
        : partsBankEmptyPanelId(opened),
  };
}

export function emptyInputsPathwayHints(opts = {}) {
  if (opts.bidOpened && occBlockedFromOpenManifest(opts)) {
    return [
      {
        label: "Re-Process in Versions →",
        payload: { id: "versions" },
        why: OCC_DROPLET_LINE,
      },
      {
        label: "Open STEP library →",
        payload: { id: "components" },
        why: "File is here — canvas preview is not part types. Types wait on droplet OCC.",
      },
    ];
  }
  if (opts.bidOpened) {
    if (formationsIdentified(opts.streams)) {
      return [
        {
          label: "Finish Pattern — Loop Monitor →",
          payload: { id: "loop_monitor" },
          why: "Authored Promote unlocked Formations. Stay here — Feed mint can continue in STEP library.",
        },
        {
          label: "Open STEP library →",
          payload: { id: "components" },
          why: "Mint fabrication types from this open bid. A .stp preview is not part_types.",
        },
      ];
    }
    return [
      {
        label: "Open STEP library →",
        payload: { id: "components" },
        why: "Mint fabrication types from this open bid. A .stp preview is not part_types.",
      },
      {
        label: "Re-Process in Versions →",
        payload: { id: "versions" },
        why: "Only if this snapshot had no ID+MEP kit.",
      },
    ];
  }
  const next = PROCESS_INPUTS_POINTER;
  return [
    {
      label: next.button,
      payload: { id: next.panelId },
      why: next.message,
    },
  ];
}
