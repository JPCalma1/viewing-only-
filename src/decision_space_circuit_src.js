/**
 * Decision Space circuit source — referenced from the same return-lane
 * status the passport already reads. Never a second roster. Never invent
 * a bind. Prefer a bound door already noted; otherwise look once.
 */

import { lastCircuitSrc } from "./circuit_bind_reading.js";
import { fetchReturnLaneStatus } from "./sharepoint_return_ui.js";

export function doorIsBound(referenced) {
  const door = String(referenced?.door || "").trim().toLowerCase();
  return Boolean(door && door !== "unknown");
}

/**
 * @param {{ prefix?: string, prior?: object|null, gatewayJson?: (path: string) => Promise<any> }} [opts]
 * @returns {Promise<object|null>}
 */
export async function referencedForDecisionSpace(opts = {}) {
  const prior = opts.prior && typeof opts.prior === "object" ? opts.prior : null;
  if (doorIsBound(prior)) return prior;
  const noted = lastCircuitSrc()?.referenced;
  if (doorIsBound(noted)) return noted;
  const prefix = String(opts.prefix || "").trim();
  if (!prefix || typeof opts.gatewayJson !== "function") {
    return prior || noted || null;
  }
  try {
    const lane = await fetchReturnLaneStatus(opts.gatewayJson, { prefix });
    const got = lane?.referenced && typeof lane.referenced === "object" ? lane.referenced : null;
    return doorIsBound(got) ? got : null;
  } catch {
    return null;
  }
}

export default { doorIsBound, referencedForDecisionSpace };
