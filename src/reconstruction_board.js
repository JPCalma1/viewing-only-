/**
 * Reconstruction wants on the existing Platform Command problem board.
 * Readings from the climb note. No new dashboard. Titles are sheet text,
 * so they are not passed through tr().
 */

function text(value) {
  return String(value == null ? "" : value).trim();
}

const MOVE_PANELS = Object.freeze({
  "Decision Space row": "decision_space",
  "Open RCD": "rcd",
  "Pull the missing sheet": "bid_upload",
});

function panelForMove(move) {
  return MOVE_PANELS[text(move)] || "decision_space";
}

/**
 * @param {object|null|undefined} climb climb note (`bid.climb`)
 * @param {object|null|undefined} [loopContext] optional loop_context fallback
 * @returns {{ id: string, priority: string, title: string, evidence: string, panelId: string }[]}
 */
export function reconstructionBoardProblems(climb, loopContext = null) {
  const top =
    (climb && climb.reconstruction && Array.isArray(climb.reconstruction.top) && climb.reconstruction.top) ||
    (climb && climb.fff && Array.isArray(climb.fff.reconstruction) && climb.fff.reconstruction) ||
    (loopContext &&
      loopContext.pdf_reconstruction &&
      Array.isArray(loopContext.pdf_reconstruction.top_wants) &&
      loopContext.pdf_reconstruction.top_wants) ||
    null;
  if (!Array.isArray(top)) return [];
  const rows = [];
  for (const want of top) {
    if (!want || typeof want !== "object") continue;
    const mark = text(want.mark || want.room);
    const missing = text(want.missing || want.question);
    const sheet = text(want.sheet || want.needed_evidence);
    const cell = text(want.cell);
    const id = text(want.id) || [missing, mark, sheet, cell].filter(Boolean).join(":");
    const title = mark && missing && !missing.startsWith(mark) ? `${mark} ${missing}` : missing;
    const move = text(want.first_move);
    if (!id || !title) continue;
    const source = [sheet, cell].filter(Boolean).join(" ");
    rows.push({
      id: id.startsWith("recon:") ? id : `recon:${id}`,
      priority: "p1",
      title,
      evidence: [move, source].filter(Boolean).join(" · "),
      panelId: panelForMove(move),
    });
  }
  return rows;
}
