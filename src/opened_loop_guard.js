/**
 * After Versions → Open, an empty panel must not send the operator back to
 * click Open on the same snapshot.
 */

import { snapshotAlreadyOpen } from "./snapshot_already_open.js";

const OPEN_LOOP = /open/i;

export { snapshotAlreadyOpen };

/**
 * @param {Array<{ id?: string, label?: string }>|null|undefined} actions
 * @param {{ id: string, label: string }} forward
 * @param {boolean} [opened]
 * @returns {Array<{ id?: string, label?: string }>}
 */
export function withoutVersionsOpenLoop(actions, forward, opened = snapshotAlreadyOpen()) {
  const list = Array.isArray(actions) ? actions : [];
  if (!opened) return list.slice();
  let used = Boolean(
    forward?.id && list.some((a) => String(a?.id || "") === String(forward.id)),
  );
  const next = [];
  for (const action of list) {
    const id = String(action?.id || "");
    const label = String(action?.label || "");
    if (id === "versions" && OPEN_LOOP.test(label)) {
      if (!used && forward?.id) {
        next.push({ id: forward.id, label: forward.label });
        used = true;
      }
      continue;
    }
    next.push(action);
  }
  return next;
}
