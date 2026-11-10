/**
 * Evidence-chain rows for the Shared problem board (Platform Command).
 *
 * Reads the gateway's `pack.evidence` glance (loop_context_evidence.py —
 * a real verify sweep over the bid's audit ledgers). Never computed or
 * invented client-side: no glance → no row; a broken chain is a named
 * problem with a Do-this pathway, not a silent state.
 */

import { tr } from "./i18n.js";
import {
  evidenceFromLoopContext,
  lastEvidence,
} from "./loop_context_client.js";

/**
 * Evidence-only `evidence:chain` problems.
 * @param {object} [input]
 * @returns {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]}
 */
export function evidenceChainBoardProblems(input = {}) {
  const glance =
    evidenceFromLoopContext(input.loopContext) || lastEvidence();
  if (!glance || glance.present !== true) return [];
  if (glance.chain_enabled !== true) return [];

  const broken = Number(glance.ledgers_broken) || 0;
  if (broken > 0) {
    return [
      {
        id: "evidence:chain",
        priority: "p1",
        title: tr("audit chain: {n} ledger(s) broken — record integrity cannot be shown").replace(
          "{n}",
          String(broken),
        ),
        evidence: tr(
          "The tamper-evident verify failed on this bid. Compose the evidence_pack in Withdraw — its verify receipt names the broken ledger for ops.",
        ),
        panelId: "withdraw",
      },
    ];
  }

  const approvals = Number(glance.approvals_count) || 0;
  if (approvals > 0 && glance.pack_fresh !== true) {
    return [
      {
        id: "evidence:chain",
        priority: "p2",
        title: tr("evidence pack: {n} approval(s) without a fresh board pack").replace(
          "{n}",
          String(approvals),
        ),
        evidence: tr(
          "Approvals exist but no clean verify receipt covers them. Compose the evidence_pack in Withdraw so a board can pin what was approved.",
        ),
        panelId: "withdraw",
      },
    ];
  }

  return [];
}
