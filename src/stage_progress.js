/**
 * Per-stage loop progress for the spine nav — the "did this bid get through
 * phase N yet?" dots.
 *
 * The operator flow is one pass per bid/RCD (open the bid → scene
 * identification → assembly-type optimization → STEP out). The nav already
 * teaches the *order*; these dots show the *position*: each tab carries a dot
 * that is grey until the stage has evidence, amber while it is in progress,
 * green when the stage's exit condition holds.
 *
 * Honesty rule: every level is derived from signals the session already has
 * (stores fed by the bus / manifest). Nothing is invented, no new fetches —
 * if the evidence isn't there the dot stays grey, which is the truth.
 */

import { computed } from "nanostores";
import {
  bidContext,
  dfmaGate,
  dfmaState,
  lastDecision,
  lastIngest,
  rcdDescriptor,
  reuseRatio,
} from "./state/stores.js";

/** Dot levels, weakest → strongest. */
export const STAGE_LEVELS = Object.freeze(["idle", "active", "done"]);

/**
 * Pure derivation (unit-tested):
 *   • bring_in   — active once a bid is open; done when files/RCD evidence
 *                  landed (an ingest row or an advertised baseline).
 *   • understand — active once a bid is open (the model loads with it); done
 *                  when a crystallization snapshot produced a reuse ratio.
 *   • decide     — active once the coordination kernel has state; done when a
 *                  decision has been recorded this session.
 *   • issue      — active once something was decided; done when the release
 *                  gate is green.
 * @param {{ bid?: object|null, ingest?: object|null, decision?: object|null,
 *           kernel?: object|null, gate?: string|null, reuse?: number|null,
 *           rcd?: { present?: boolean }|null }} s
 * @returns {{ bring_in: string, understand: string, decide: string, issue: string }}
 */
export function deriveStageProgress(s = {}) {
  const lvl = (done, touched) => (done ? "done" : touched ? "active" : "idle");
  const bidOpen = Boolean(s.bid);
  return {
    bring_in: lvl(bidOpen && Boolean(s.ingest || (s.rcd && s.rcd.present)), bidOpen),
    understand: lvl(s.reuse != null, bidOpen),
    decide: lvl(Boolean(s.decision), Boolean(s.kernel)),
    issue: lvl(String(s.gate || "") === "pass", Boolean(s.decision)),
  };
}

/** Live computed over the session stores; the spine nav subscribes to this. */
export const stageProgress = computed(
  [bidContext, lastIngest, lastDecision, dfmaState, dfmaGate, reuseRatio, rcdDescriptor],
  (bid, ingest, decision, kernel, gate, reuse, rcd) =>
    deriveStageProgress({ bid, ingest, decision, kernel, gate, reuse, rcd }),
);

/** Short state word per level (translated at the call site). */
export const STAGE_LEVEL_WORDS = Object.freeze({
  idle: "not started",
  active: "in progress",
  done: "done",
});

/** Dot styles; the spine shell appends this to its injected sheet. */
export const STAGE_DOT_CSS = `
  .luxon-shell-root[data-spine="1"] .spine-stage-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    display: inline-block;
    margin-right: 6px;
    background: #3a4250;
    border: 1px solid #4a5260;
    vertical-align: 1px;
  }
  .luxon-shell-root[data-spine="1"] .spine-stage-dot--active {
    background: var(--lux-check-fg, #f6c177);
    border-color: var(--lux-check-border, #5a4524);
  }
  .luxon-shell-root[data-spine="1"] .spine-stage-dot--done {
    background: var(--lux-go-fg, #9be6a8);
    border-color: var(--lux-go-border, #2f6b3a);
  }
`;
