/**
 * WELL 9 — the thread never says the vendor is · a price total · % · bid price.
 * Pure. Refuses a poisoned line. Never a sum.
 */
export const VOLUME_FORBID = /the vendor is|bid price|price total|%/i;

/**
 * @param {string} line
 * @returns {string} line, or empty when forbidden
 */
export function volumeForbidLine(line) {
  const said = String(line ?? "").trim();
  if (!said || VOLUME_FORBID.test(said)) return "";
  return said;
}

export default { volumeForbidLine, VOLUME_FORBID };
