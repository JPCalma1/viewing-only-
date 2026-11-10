/**
 * R-6 — join asked (staged sha vs pull hash) or basename admitted.
 * Never invents a digest. Printing sha256 as identity is theatre.
 */

export const JOIN_ASKED = "asked";
export const JOIN_ADMITTED = "basename_admitted";
export const JOIN_MISMATCH = "hash_mismatch";

export const JOIN_ASKED_LINE = "join asked";
export const JOIN_ADMITTED_LINE = "basename admitted";
export const JOIN_MISMATCH_LINE = "join mismatch";

/**
 * @param {unknown} hex
 * @returns {string}
 */
export function normalizeJoinSha(hex) {
  const h = String(hex || "")
    .trim()
    .toLowerCase();
  if (h.length < 16 || /[^0-9a-f]/.test(h)) return "";
  return h;
}

/**
 * @param {{ stagedSha?: unknown, pullSha?: unknown, sha256?: unknown, checksum?: unknown, pull_sha256?: unknown, pullSha256?: unknown }|null|undefined} row
 * @returns {{ join: string, asked: boolean, match: boolean|null, admitted: string, label: string }}
 */
export function joinHonesty(row) {
  const blob = row && typeof row === "object" ? row : {};
  const staged = normalizeJoinSha(blob.stagedSha || blob.sha256 || blob.checksum);
  const pull = normalizeJoinSha(blob.pullSha || blob.pull_sha256 || blob.pullSha256);
  if (staged && pull) {
    if (staged === pull) {
      return {
        join: JOIN_ASKED,
        asked: true,
        match: true,
        admitted: "",
        label: JOIN_ASKED_LINE,
      };
    }
    return {
      join: JOIN_MISMATCH,
      asked: true,
      match: false,
      admitted: "",
      label: JOIN_MISMATCH_LINE,
    };
  }
  const one = Boolean(staged || pull);
  return {
    join: one ? JOIN_ADMITTED : "",
    asked: false,
    match: null,
    admitted: one ? "basename" : "",
    label: one ? JOIN_ADMITTED_LINE : "",
  };
}

/**
 * @param {unknown} step
 * @returns {string}
 */
export function processJoinLine(step) {
  const blob = step && typeof step === "object" ? step.join : null;
  if (!blob || typeof blob !== "object") return "";
  const mismatch = Number(blob.hash_mismatch) || 0;
  const asked = Number(blob.asked) || 0;
  const admitted = Number(blob.basename_admitted) || 0;
  if (mismatch > 0) return JOIN_MISMATCH_LINE;
  if (asked > 0) return JOIN_ASKED_LINE;
  if (admitted > 0) return JOIN_ADMITTED_LINE;
  return "";
}

export default { joinHonesty, processJoinLine };
