/**
 * Phase D2 — map each stored Process failure code to one plain sentence and one action.
 *
 * Mirrors `app/openclaw/process_failure_words.py`.
 * A failure with no stored reason (runs before Oct 23, bare `exit_2`,
 * `no_stored_error`, or `no_named_cause`) says:
 * "This run is older than the failure record. Run Process again to see why."
 * Never a bare `exit_2`.
 */

export const OLDER_THAN_FAILURE_RECORD_SENTENCE =
  "This run is older than the failure record.";
export const OLDER_THAN_FAILURE_RECORD_ACTION =
  "Run Process again to see why.";
export const OLDER_THAN_FAILURE_RECORD_LINE = `${OLDER_THAN_FAILURE_RECORD_SENTENCE} ${OLDER_THAN_FAILURE_RECORD_ACTION}`;

const _UNRECORDED_CODES = new Set([
  "",
  "failed",
  "exit_2",
  "no_stored_error",
  "no_named_cause",
  "unread",
  "job_cause_unread",
]);

export const FAILURE_WORDS = Object.freeze({
  no_cad_source: Object.freeze([
    "This folder has no readable CAD, PDF, or BOQ spreadsheet for Process to extract.",
    "Add or export a STEP (.stp), IFC, DXF, PDF drawing, or BOQ .xlsx, then run Process again.",
  ]),
  FileNotFoundError: Object.freeze([
    "Process could not find a readable input file in this bid folder.",
    "Check that a STEP (.stp), IFC, DXF, PDF drawing, or BOQ .xlsx is staged, then run Process again.",
  ]),
  generate_plan_index_and_boq: Object.freeze([
    "Process stopped while indexing the drawings and BOQ spreadsheets.",
    "Check the uploaded PDF or workbook for corruption, or run Process again.",
  ]),
  boq_to_placeholder_ifc: Object.freeze([
    "Process stopped while building the placeholder 3D view from the BOQ rows.",
    "Check that the BOQ workbook has valid item and quantity columns, then run Process again.",
  ]),
  runner_capacity_full: Object.freeze([
    "The Process worker was full when this run was requested.",
    "Wait a moment and run Process again in Versions.",
  ]),
  budget_exceeded: Object.freeze([
    "This bid exceeded the single-run file or time budget during Process.",
    "Split very large reference archives out of the bound folder, then run Process again.",
  ]),
  publish_in_flight: Object.freeze([
    "Another Process run was already active for this bid.",
    "Wait for the active run in Versions to finish before starting another.",
  ]),
  parser_deadline: Object.freeze([
    "A large CAD or drawing file exceeded the parser time limit.",
    "Export a lighter STEP (.stp) or DXF from your CAD tool, then run Process again.",
  ]),
  write_artefacts_failed: Object.freeze([
    "Process extracted the files but could not finish writing the output package.",
    "Run Process again in Versions to retry writing the snapshot.",
  ]),
  corrupt_input: Object.freeze([
    "One of the staged CAD or workbook files is corrupt or truncated.",
    "Re-export the affected file and pull or upload it again.",
  ]),
  unsupported_extraction: Object.freeze([
    "This folder contains only file formats Process does not extract directly.",
    "Export STEP (.stp), IFC, or DXF from your CAD software, then run Process again.",
  ]),
  authorization: Object.freeze([
    "The Process worker could not access the runtime environment or storage credentials.",
    "Run Process again in Versions; if it repeats, ask an administrator to check worker credentials.",
  ]),
  throttled: Object.freeze([
    "An upstream service throttled requests during this Process run.",
    "Wait a minute and run Process again in Versions.",
  ]),
  timeout: Object.freeze([
    "The Process run timed out before finishing extraction.",
    "Run Process again in Versions, or split oversized files if it repeats.",
  ]),
  TimeoutError: Object.freeze([
    "The Process run timed out while reading a file.",
    "Run Process again in Versions, or re-export the largest file if it repeats.",
  ]),
  orphaned: Object.freeze([
    "The Process worker restarted while this run was in flight.",
    "Run Process again in Versions to start a fresh run.",
  ]),
  stalled_no_worker: Object.freeze([
    "This Process run stopped without a worker finishing it.",
    "Press Process again in Versions to start a clean run.",
  ]),
  exit_1: Object.freeze([
    "The Process worker stopped before finishing extraction.",
    "Run Process again in Versions to retry on the current worker.",
  ]),
  exit_124: Object.freeze([
    "The Process worker hit its run time ceiling before finishing.",
    "Run Process again in Versions, or trim oversized reference files.",
  ]),
  exit_137: Object.freeze([
    "The Process worker ran out of memory on a large model.",
    "Export a lighter STEP (.stp) or DXF and run Process again.",
  ]),
  exit_neg9: Object.freeze([
    "The Process worker was terminated by system memory limits.",
    "Export a lighter STEP (.stp) or DXF and run Process again.",
  ]),
  exit_neg15: Object.freeze([
    "The Process worker was stopped during a service restart.",
    "Run Process again in Versions now that the worker is back.",
  ]),
});

function _normalizeCode(raw) {
  let text = String(raw ?? "").trim();
  if (!text) return "";
  if (text.includes(":")) {
    const after = text.split(":", 2)[1].trim();
    if (after) text = after;
  }
  const paren = /\(([A-Za-z_][A-Za-z0-9_.]*)\)/.exec(text);
  if (paren) return paren[1].trim();
  if (FAILURE_WORDS[text] || _UNRECORDED_CODES.has(text)) return text;
  for (const known of [
    ...Object.keys(FAILURE_WORDS),
    "exit_2",
    "no_stored_error",
    "no_named_cause",
  ]) {
    if (new RegExp(`\\b${known}\\b`).test(text)) return known;
  }
  const head = /^[A-Za-z_][A-Za-z0-9_.]{0,47}/.exec(text);
  return head ? head[0] : text;
}

/**
 * @param {unknown} raw
 * @returns {{ code: string, sentence: string, action: string, line: string }}
 */
export function describeProcessFailure(raw) {
  const rawStr = String(raw ?? "").trim();
  const code = _normalizeCode(rawStr);
  if (
    !code ||
    _UNRECORDED_CODES.has(code) ||
    /no stored error/i.test(rawStr)
  ) {
    return {
      code: code || "no_stored_error",
      sentence: OLDER_THAN_FAILURE_RECORD_SENTENCE,
      action: OLDER_THAN_FAILURE_RECORD_ACTION,
      line: OLDER_THAN_FAILURE_RECORD_LINE,
    };
  }
  if (FAILURE_WORDS[code]) {
    const [sentence, action] = FAILURE_WORDS[code];
    return {
      code,
      sentence,
      action,
      line: `${sentence} ${action}`,
    };
  }
  if (code.startsWith("exit_")) {
    const sentence =
      "The Process worker exited unexpectedly before finishing.";
    const action = "Run Process again in Versions to retry.";
    return { code, sentence, action, line: `${sentence} ${action}` };
  }
  const sentence = `Process stopped on ${code}.`;
  const action = "Run Process again in Versions, or check the staged files.";
  return { code, sentence, action, line: `${sentence} ${action}` };
}

/**
 * @param {unknown} raw
 * @returns {string}
 */
export function processFailureLine(raw) {
  return describeProcessFailure(raw).line;
}

/**
 * Extract a known Process failure code mentioned in user text or error text.
 * @param {unknown} text
 * @returns {string}
 */
export function detectProcessFailureMention(text) {
  const s = String(text ?? "");
  if (!s) return "";
  for (const code of [
    "exit_2",
    "no_stored_error",
    "no_named_cause",
    ...Object.keys(FAILURE_WORDS),
  ]) {
    if (new RegExp(`\\b${code}\\b`, "i").test(s)) return code;
  }
  return "";
}

export default {
  FAILURE_WORDS,
  OLDER_THAN_FAILURE_RECORD_SENTENCE,
  OLDER_THAN_FAILURE_RECORD_ACTION,
  OLDER_THAN_FAILURE_RECORD_LINE,
  describeProcessFailure,
  processFailureLine,
  detectProcessFailureMention,
};
