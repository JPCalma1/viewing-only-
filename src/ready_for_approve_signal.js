/**
 * Ready for Approve — pure orchestration posture (never invents gate Go).
 *
 * Ready when Process is done (openable snapshot), not still publishing, and
 * human clearance is still owed (deliverables awaiting and/or release gate
 * not Go). Pathway target is Withdraw where Approve lives.
 */

/**
 * Last live deliverables-awaiting count (Platform Command refresh) — so the
 * day-one strip can be honest without its own fetch. null = never witnessed.
 * Same fail-open cache pattern as readFffWipStreams.
 * @type {number|null}
 */
let _cachedDeliverablesAwaiting = null;

/** @param {number|null|undefined} n */
export function noteDeliverablesAwaiting(n) {
  if (n == null) return;
  const v = Number(n);
  if (Number.isFinite(v) && v >= 0) _cachedDeliverablesAwaiting = v;
}

/** @returns {number|null} null when no live count has been witnessed yet */
export function readDeliverablesAwaiting() {
  return _cachedDeliverablesAwaiting;
}

/**
 * @param {unknown} gate
 * @returns {boolean}
 */
export function gateIsGo(gate) {
  const g = String(gate ?? "")
    .trim()
    .toLowerCase();
  return g === "pass" || g === "go";
}

/**
 * @param {unknown} gate
 * @returns {boolean}
 */
function gateOwesClearance(gate) {
  const raw = String(gate ?? "").trim();
  if (!raw || raw === "—" || raw === "-" || raw.toLowerCase() === "null") {
    return false;
  }
  return !gateIsGo(raw);
}

/**
 * @param {{
 *   hasOpenable?: boolean,
 *   processWaiting?: boolean,
 *   deliverablesAwaiting?: number|null,
 *   gate?: unknown,
 * }} [input]
 * @returns {{
 *   ready: boolean,
 *   needDraft: boolean,
 *   panelId: "withdraw",
 *   evidence: string,
 * }}
 */
export function readyForApproveSignal({
  hasOpenable = false,
  processWaiting = false,
  deliverablesAwaiting = 0,
  gate = null,
} = {}) {
  if (!hasOpenable || processWaiting) {
    return { ready: false, needDraft: false, panelId: "withdraw", evidence: "" };
  }
  const awaiting = Number(deliverablesAwaiting) || 0;
  const gateOwes = gateOwesClearance(gate);
  // Ready for Approve only when something exists to Approve — not gate Hold alone.
  if (awaiting > 0) {
    const parts = [`${awaiting} deliverable(s) awaiting`];
    if (gateOwes) {
      parts.push(`release gate ${String(gate).trim()}`);
    }
    return {
      ready: true,
      needDraft: false,
      panelId: "withdraw",
      evidence: parts.join(" · "),
    };
  }
  if (gateOwes) {
    return {
      ready: false,
      needDraft: true,
      panelId: "withdraw",
      evidence: `release gate ${String(gate).trim()} · create draft first`,
    };
  }
  return { ready: false, needDraft: false, panelId: "withdraw", evidence: "" };
}
